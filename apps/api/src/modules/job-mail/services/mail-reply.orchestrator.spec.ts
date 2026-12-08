import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { JobMailKindEnum, JobMailMessageStatusEnum, JobMailProviderEnum, MailReplyKindEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { ApplicationService } from '../../applications/services/application.service.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import type { JobMailMessageInsertType } from '../interfaces/job-mail-message-row.interface.js';
import type { IJobMailHeaders } from '../interfaces/job-mail-message.interface.js';
import type { IJobMailbox } from '../interfaces/job-mail-provider.interface.js';
import type { IMailReplyCandidate } from '../interfaces/mail-reply-match.interface.js';
import type { IMailReply } from '../interfaces/mail-reply.interface.js';
import { JobMailMessageRepository } from '../repositories/job-mail-message.repository.js';
import { MailReplyOrchestrator } from './mail-reply.orchestrator.js';
import { MailReplyService } from './mail-reply.service.js';

/**
 * Headers of a fictional reply, received at noon local time
 *
 * @type {IJobMailHeaders}
 */
const HEADERS: IJobMailHeaders = {
  providerId: '7:1',
  messageKey: '<reply-1@example.com>',
  senderName: 'Northwind Talent',
  senderAddress: 'no-reply@careers.northwind.example',
  subject: 'Your application',
  receivedAt: new Date(2026, 11, 3, 12)
};

/**
 * Row of the e-mail as the reading builds it
 *
 * @type {JobMailMessageInsertType}
 */
const ROW: JobMailMessageInsertType = {
  job_mail_message_key: '<reply-1@example.com>',
  job_mail_message_provider: JobMailProviderEnum.IMAP,
  job_mail_message_provider_id: '7:1',
  job_mail_message_sender_domain: 'careers.northwind.example',
  job_mail_message_received_at: HEADERS.receivedAt,
  job_mail_message_kind: JobMailKindEnum.RECRUITER,
  job_mail_message_status: JobMailMessageStatusEnum.PROCESSED
};

/**
 * An application of the company
 *
 * @type {IMailReplyCandidate}
 */
const APPLICATION: IMailReplyCandidate = {
  applicationId: 4,
  vacancyId: 40,
  company: 'Northwind',
  title: 'Senior Backend Engineer',
  vacancyURL: 'https://careers.northwind.example/jobs/7',
  sourceURL: 'https://careers.northwind.example/jobs',
  sourceFetchMode: SourceFetchModeEnum.HTML
};

/**
 * What the LLM read
 *
 * @param {Partial<IMailReply>} changes
 *
 * @returns {IMailReply}
 */
function reply(changes: Partial<IMailReply> = {}): IMailReply {
  return {
    company: 'Northwind',
    position: null,
    kind: MailReplyKindEnum.INTERVIEW,
    eventDate: '2026-12-08',
    summary: 'Invited to a call',
    ...changes
  };
}

describe('MailReplyOrchestrator (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: MailReplyOrchestrator;
  let mailReplyService: DeepMocked<MailReplyService>;
  let applicationService: DeepMocked<ApplicationService>;
  let events: DeepMocked<PipelineEventsService>;
  let jobMailMessages: DeepMocked<JobMailMessageRepository>;
  let jobMailbox: DeepMocked<IJobMailbox>;

  beforeEach(async () => {
    mailReplyService = createMock<MailReplyService>();
    applicationService = createMock<ApplicationService>();
    events = createMock<PipelineEventsService>();
    jobMailMessages = createMock<JobMailMessageRepository>();
    jobMailbox = createMock<IJobMailbox>();
    jobMailbox.fetchMessage.mockResolvedValue({ ...HEADERS, html: null, text: 'We would like to schedule a call' });
    mailReplyService.read.mockResolvedValue(reply());
    jobMailMessages.findReplyCandidates.mockResolvedValue([APPLICATION]);
    jobMailMessages.save.mockResolvedValue(90);
    applicationService.addEvent.mockResolvedValue(true);
    moduleFixture = await Test.createTestingModule({
      providers: [
        MailReplyOrchestrator,
        { provide: MailReplyService, useValue: mailReplyService },
        { provide: ApplicationService, useValue: applicationService },
        { provide: PipelineEventsService, useValue: events },
        { provide: JobMailMessageRepository, useValue: jobMailMessages }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(MailReplyOrchestrator);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('read', () => {
    it('records the reply, writes the status it names into its application and tells the owner', async () => {
      const outcome = await subjectUnderTest.read({ jobMailbox, headers: HEADERS, row: ROW, replay: false });

      expect(mailReplyService.read).toHaveBeenCalledWith(expect.objectContaining({ text: 'We would like to schedule a call' }));
      expect(jobMailMessages.save).toHaveBeenCalledWith({
        ...ROW,
        job_mail_message_kind: 'recruiter',
        job_mail_message_status: 'processed',
        job_mail_message_reply_kind: 'interview',
        application_id: 4
      });
      expect(applicationService.addEvent).toHaveBeenCalledWith({
        applicationId: 4,
        status: 'interview',
        at: '2026-12-03',
        note: 'Invited to a call (2026-12-08)',
        source: 'mail',
        jobMailMessageId: 90,
        unview: true
      });
      expect(events.mailReplied).toHaveBeenCalledWith({
        job_mail_message_id: 90,
        kind: 'interview',
        status: 'interview',
        company: 'Northwind',
        summary: 'Invited to a call',
        event_date: '2026-12-08',
        vacancy_id: 40,
        fitting_vacancy_ids: []
      });
      expect(outcome).toEqual({ processed: true, matched: true, status: 'interview' });
    });

    it('looks for the applications opened up to a day after the e-mail — the owner presses Applied after the confirmation', async () => {
      await subjectUnderTest.read({ jobMailbox, headers: HEADERS, row: ROW, replay: false });

      expect(jobMailMessages.findReplyCandidates).toHaveBeenCalledWith(new Date(2026, 11, 4, 12));
    });

    it('writes the confirmation that the application arrived, leaving the application opened', async () => {
      mailReplyService.read.mockResolvedValue(reply({ kind: MailReplyKindEnum.RECEIVED, eventDate: null }));

      await subjectUnderTest.read({ jobMailbox, headers: HEADERS, row: ROW, replay: false });

      expect(applicationService.addEvent).toHaveBeenCalledWith(expect.objectContaining({ status: 'responded', unview: false }));
    });

    it('writes no status for a reply that names none, and still tells the owner', async () => {
      mailReplyService.read.mockResolvedValue(reply({ kind: MailReplyKindEnum.OTHER, eventDate: null }));

      const outcome = await subjectUnderTest.read({ jobMailbox, headers: HEADERS, row: ROW, replay: false });

      expect(applicationService.addEvent).not.toHaveBeenCalled();
      expect(events.mailReplied).toHaveBeenCalledWith(expect.objectContaining({ status: null, vacancy_id: 40 }));
      expect(outcome).toEqual({ processed: true, matched: true, status: null });
    });

    it('writes nothing into an application when the e-mail does not pick one, and names the ones that fitted', async () => {
      jobMailMessages.findReplyCandidates.mockResolvedValue([
        APPLICATION,
        { ...APPLICATION, applicationId: 5, vacancyId: 50, title: 'Data Engineer' }
      ]);

      const outcome = await subjectUnderTest.read({ jobMailbox, headers: HEADERS, row: ROW, replay: false });

      expect(jobMailMessages.save).toHaveBeenCalledWith(expect.objectContaining({ application_id: null }));
      expect(applicationService.addEvent).not.toHaveBeenCalled();
      expect(events.mailReplied).toHaveBeenCalledWith(
        expect.objectContaining({ status: null, vacancy_id: null, fitting_vacancy_ids: [40, 50] })
      );
      expect(outcome).toEqual({ processed: true, matched: false, status: null });
    });

    it('names the company by the sender name, then by the sender domain, when the e-mail names none', async () => {
      mailReplyService.read.mockResolvedValue(reply({ company: null }));
      jobMailMessages.findReplyCandidates.mockResolvedValue([]);

      await subjectUnderTest.read({ jobMailbox, headers: HEADERS, row: ROW, replay: false });
      await subjectUnderTest.read({ jobMailbox, headers: { ...HEADERS, senderName: null }, row: ROW, replay: false });

      expect(events.mailReplied.mock.calls.map(([job]) => job.company)).toEqual(['Northwind Talent', 'careers.northwind.example']);
    });

    it('counts no status when the application is gone before the event is written', async () => {
      applicationService.addEvent.mockResolvedValue(false);

      await expect(subjectUnderTest.read({ jobMailbox, headers: HEADERS, row: ROW, replay: false })).resolves.toEqual({
        processed: true,
        matched: true,
        status: null
      });
    });

    it('tells the owner nothing by itself while the mailbox is read again', async () => {
      await subjectUnderTest.read({ jobMailbox, headers: HEADERS, row: ROW, replay: true });

      expect(applicationService.addEvent).toHaveBeenCalledTimes(1);
      expect(events.mailReplied).not.toHaveBeenCalled();
    });

    it('records a reply that failed for good as failed with its code', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      mailReplyService.read.mockRejectedValue(new Error('LLM_OUTPUT_SCHEMA_INVALID: kind'));

      const outcome = await subjectUnderTest.read({ jobMailbox, headers: HEADERS, row: ROW, replay: false });

      expect(jobMailMessages.save).toHaveBeenCalledWith({
        ...ROW,
        job_mail_message_status: 'failed',
        job_mail_message_error: 'LLM_OUTPUT_SCHEMA_INVALID'
      });
      expect(warn).toHaveBeenCalledWith({ message: 'Mail reply failed', providerId: '7:1', code: 'LLM_OUTPUT_SCHEMA_INVALID' });
      expect(applicationService.addEvent).not.toHaveBeenCalled();
      expect(events.mailReplied).not.toHaveBeenCalled();
      expect(outcome).toEqual({ processed: false, matched: false, status: null });
    });

    it('passes a transient failure on and records nothing', async () => {
      const transient = new Error('LLM_TIMEOUT: 60000 ms');

      mailReplyService.read.mockRejectedValue(transient);

      await expect(subjectUnderTest.read({ jobMailbox, headers: HEADERS, row: ROW, replay: false })).rejects.toBe(transient);
      expect(jobMailMessages.save).not.toHaveBeenCalled();
    });
  });

  describe('preview', () => {
    it('reads the reply and finds its application, storing and sending nothing', async () => {
      await expect(subjectUnderTest.preview(jobMailbox, HEADERS)).resolves.toEqual({
        reply: reply(),
        match: { application: APPLICATION, fitting: [APPLICATION] },
        status: 'interview'
      });
      expect(jobMailMessages.save).not.toHaveBeenCalled();
      expect(applicationService.addEvent).not.toHaveBeenCalled();
      expect(events.mailReplied).not.toHaveBeenCalled();
    });

    it('names no status without an application', async () => {
      jobMailMessages.findReplyCandidates.mockResolvedValue([]);

      await expect(subjectUnderTest.preview(jobMailbox, HEADERS)).resolves.toMatchObject({ status: null });
    });
  });
});
