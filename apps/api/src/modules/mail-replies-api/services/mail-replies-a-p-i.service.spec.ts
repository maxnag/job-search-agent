import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { JobMailMessageStatusEnum, MailReplyKindEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { MailReplyDecisionResultEnum } from '../../job-mail/enums/mail-reply-decision-result.enum.js';
import type { IMailReplyRow } from '../../job-mail/interfaces/mail-reply-row.interface.js';
import { MailReplyDecisionService } from '../../job-mail/services/mail-reply-decision.service.js';
import { MailRepliesAPIService } from './mail-replies-a-p-i.service.js';

/**
 * A stored reply tied to no application
 *
 * @type {IMailReplyRow}
 */
const REPLY: IMailReplyRow = {
  jobMailMessageId: 9,
  messageKey: '<reply-9@example.com>',
  status: JobMailMessageStatusEnum.UNMATCHED,
  kind: MailReplyKindEnum.REJECTED,
  company: 'Northwind',
  position: 'Data Engineer',
  summary: 'They went on with others',
  eventDate: null,
  senderDomain: 'talent.northwind.example',
  receivedAt: new Date('2026-11-25T12:00:00Z'),
  applicationId: null,
  byOwner: false
};

describe('MailRepliesAPIService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: MailRepliesAPIService;
  let decisions: DeepMocked<MailReplyDecisionService>;

  beforeEach(async () => {
    decisions = createMock<MailReplyDecisionService>();
    decisions.bind.mockResolvedValue(MailReplyDecisionResultEnum.DONE);
    decisions.bindByURL.mockResolvedValue(MailReplyDecisionResultEnum.DONE);
    decisions.dismiss.mockResolvedValue(MailReplyDecisionResultEnum.DONE);
    decisions.unbind.mockResolvedValue(MailReplyDecisionResultEnum.DONE);
    moduleFixture = await Test.createTestingModule({
      providers: [MailRepliesAPIService, { provide: MailReplyDecisionService, useValue: decisions }]
    }).compile();

    subjectUnderTest = moduleFixture.get(MailRepliesAPIService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('findAll', () => {
    it('answers each reply in snake_case with the applications that fit it', async () => {
      decisions.findUnmatched.mockResolvedValue({
        total: 1,
        replies: [
          {
            reply: REPLY,
            fitting: [
              {
                applicationId: 4,
                vacancyId: 40,
                company: 'Northwind',
                companyKey: 'northwind',
                title: 'Data Engineer',
                vacancyURL: 'https://jobs.board.example/40',
                sourceURL: 'https://jobs.board.example',
                sourceFetchMode: SourceFetchModeEnum.HTML,
                appliedAt: new Date('2026-11-20T10:00:00Z')
              }
            ]
          }
        ]
      });

      await expect(subjectUnderTest.findAll()).resolves.toEqual({
        total: 1,
        mail_replies: [
          {
            job_mail_message_id: 9,
            kind: 'rejected',
            company: 'Northwind',
            position: 'Data Engineer',
            summary: 'They went on with others',
            event_date: null,
            sender_domain: 'talent.northwind.example',
            received_at: '2026-11-25T12:00:00.000Z',
            message_id: '<reply-9@example.com>',
            fitting: [{ application_id: 4, vacancy_id: 40, title: 'Data Engineer', company: 'Northwind' }]
          }
        ]
      });
    });

    it('gives no Message-ID for an e-mail keyed by its provider id', async () => {
      decisions.findUnmatched.mockResolvedValue({ total: 1, replies: [{ reply: { ...REPLY, messageKey: 'imap:7:9' }, fitting: [] }] });

      const list = await subjectUnderTest.findAll();

      expect(list.mail_replies[0]?.message_id).toBeNull();
    });
  });

  it('counts the replies that wait', async () => {
    decisions.countUnmatched.mockResolvedValue(2);

    await expect(subjectUnderTest.count()).resolves.toEqual({ total: 2 });
  });

  describe('decisions', () => {
    it('ties a reply by the link of a vacancy', async () => {
      await expect(subjectUnderTest.bindByURL(9, 'https://jobs.board.example/northwind/8')).resolves.toBeUndefined();
      expect(decisions.bindByURL).toHaveBeenCalledWith(9, 'https://jobs.board.example/northwind/8');
    });

    it.each([
      [MailReplyDecisionResultEnum.NOT_FOUND, NotFoundException, 'MAIL_REPLY_NOT_FOUND'],
      [MailReplyDecisionResultEnum.DECIDED, ConflictException, 'MAIL_REPLY_DECIDED']
    ])('refuses a tie by a link the decision answers %s', async (result, type, code) => {
      decisions.bindByURL.mockResolvedValue(result);

      const error = await subjectUnderTest.bindByURL(9, 'https://jobs.board.example/northwind/8').catch((thrown: unknown) => thrown);

      expect(error).toBeInstanceOf(type);
      expect((error as NotFoundException).getResponse()).toMatchObject({ code });
    });

    it('ties, sets aside and unties a reply', async () => {
      await subjectUnderTest.bind(9, 40);
      await subjectUnderTest.dismiss(9);
      await subjectUnderTest.unbind(9);

      expect(decisions.bind).toHaveBeenCalledWith(9, 40);
      expect(decisions.dismiss).toHaveBeenCalledWith(9);
      expect(decisions.unbind).toHaveBeenCalledWith(9);
    });

    it('answers 404 MAIL_REPLY_NOT_FOUND for no such reply', async () => {
      decisions.dismiss.mockResolvedValue(MailReplyDecisionResultEnum.NOT_FOUND);

      const error = await subjectUnderTest.dismiss(9).catch((thrown: unknown) => thrown);

      expect(error).toBeInstanceOf(NotFoundException);
      expect((error as NotFoundException).getResponse()).toMatchObject({ code: 'MAIL_REPLY_NOT_FOUND' });
    });

    it('answers 409 MAIL_REPLY_DECIDED for a reply decided already', async () => {
      decisions.unbind.mockResolvedValue(MailReplyDecisionResultEnum.DECIDED);

      const error = await subjectUnderTest.unbind(9).catch((thrown: unknown) => thrown);

      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getResponse()).toMatchObject({ code: 'MAIL_REPLY_DECIDED' });
    });

    it('answers 409 VACANCY_NOT_APPLIED for a vacancy without an application', async () => {
      decisions.bind.mockResolvedValue(MailReplyDecisionResultEnum.NOT_APPLIED);

      const error = await subjectUnderTest.bind(9, 41).catch((thrown: unknown) => thrown);

      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getResponse()).toMatchObject({
        code: 'VACANCY_NOT_APPLIED',
        message: 'The vacancy 41 has no application'
      });
    });
  });
});
