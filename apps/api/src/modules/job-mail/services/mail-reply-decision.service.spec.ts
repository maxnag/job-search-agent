import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { JobMailMessageStatusEnum, MailReplyKindEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { createQueueAddLimitMock, passQueueAddLimit } from '../../../../test/queue-add-limit.mock.js';
import type { IApplicationRow } from '../../applications/interfaces/application-filter.interface.js';
import { ApplicationRepository } from '../../applications/repositories/application.repository.js';
import { ApplicationService } from '../../applications/services/application.service.js';
import { QueueAddLimitService } from '../../redis/services/queue-add-limit.service.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import type { IJobMailHeaders } from '../interfaces/job-mail-message.interface.js';
import type { IMailReplyCandidate } from '../interfaces/mail-reply-match.interface.js';
import type { IMailReplyRow } from '../interfaces/mail-reply-row.interface.js';
import { JobMailMessageRepository } from '../repositories/job-mail-message.repository.js';
import { MailReplyDecisionService } from './mail-reply-decision.service.js';
import { ManualVacancyService } from './manual-vacancy.service.js';

/**
 * When the fictional reply came — noon UTC, the same day in any zone of the owner
 *
 * @type {Date}
 */
const RECEIVED_AT = new Date('2026-11-25T12:00:00Z');

/**
 * An application of a fictional company
 *
 * @param {Partial<IMailReplyCandidate>} changes
 *
 * @returns {IMailReplyCandidate}
 */
function candidate(changes: Partial<IMailReplyCandidate> = {}): IMailReplyCandidate {
  return {
    applicationId: 4,
    vacancyId: 40,
    company: 'Northwind',
    companyKey: 'northwind',
    title: 'Senior Backend Engineer',
    vacancyURL: 'https://jobs.board.example/northwind/7',
    sourceURL: 'https://jobs.board.example/northwind',
    sourceFetchMode: SourceFetchModeEnum.HTML,
    appliedAt: new Date('2026-11-20T10:00:00Z'),
    ...changes
  };
}

/**
 * A stored reply
 *
 * @param {Partial<IMailReplyRow>} changes
 *
 * @returns {IMailReplyRow}
 */
function stored(changes: Partial<IMailReplyRow> = {}): IMailReplyRow {
  return {
    jobMailMessageId: 9,
    messageKey: '<reply-9@example.com>',
    status: JobMailMessageStatusEnum.UNMATCHED,
    kind: MailReplyKindEnum.INTERVIEW,
    company: 'Northwind',
    position: null,
    summary: 'Invited to a call',
    eventDate: '2026-12-01',
    senderDomain: 'talent.northwind.example',
    receivedAt: RECEIVED_AT,
    applicationId: null,
    byOwner: false,
    ...changes
  };
}

/**
 * Headers of a fictional e-mail
 *
 * @param {Partial<IJobMailHeaders>} changes
 *
 * @returns {IJobMailHeaders}
 */
function headers(changes: Partial<IJobMailHeaders> = {}): IJobMailHeaders {
  return {
    providerId: '7',
    messageKey: '<mail-7@example.com>',
    senderName: 'Northwind',
    senderAddress: 'no-reply@northwind.example',
    subject: 'Thank you from Northwind',
    receivedAt: RECEIVED_AT,
    ...changes
  };
}

describe('MailReplyDecisionService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: MailReplyDecisionService;
  let applicationService: DeepMocked<ApplicationService>;
  let events: DeepMocked<PipelineEventsService>;
  let applications: DeepMocked<ApplicationRepository>;
  let jobMailMessages: DeepMocked<JobMailMessageRepository>;
  let manualVacancies: DeepMocked<ManualVacancyService>;
  let queueAddLimit: DeepMocked<QueueAddLimitService>;

  beforeEach(async () => {
    applicationService = createMock<ApplicationService>();
    events = createMock<PipelineEventsService>();
    applications = createMock<ApplicationRepository>();
    jobMailMessages = createMock<JobMailMessageRepository>();
    manualVacancies = createMock<ManualVacancyService>();
    manualVacancies.findOrCreate.mockResolvedValue({ vacancyId: 40, created: true });
    applicationService.addEvent.mockResolvedValue(true);
    jobMailMessages.findReply.mockResolvedValue(stored());
    jobMailMessages.findLearnedCompany.mockResolvedValue(null);
    jobMailMessages.findRepliedDomains.mockResolvedValue([]);
    jobMailMessages.findLearnedCompanies.mockResolvedValue(new Map());
    jobMailMessages.findReplyCandidates.mockResolvedValue([candidate()]);
    jobMailMessages.findUnmatched.mockResolvedValue({ total: 1, replies: [stored()] });
    applications.findByVacancy.mockResolvedValue({ applicationId: 4, companyKey: 'northwind' } as IApplicationRow);
    applications.findOne.mockResolvedValue({ applicationId: 4, companyKey: 'northwind' } as IApplicationRow);
    queueAddLimit = createQueueAddLimitMock();
    moduleFixture = await Test.createTestingModule({
      providers: [
        MailReplyDecisionService,
        { provide: ApplicationService, useValue: applicationService },
        { provide: PipelineEventsService, useValue: events },
        { provide: ApplicationRepository, useValue: applications },
        { provide: JobMailMessageRepository, useValue: jobMailMessages },
        { provide: ManualVacancyService, useValue: manualVacancies },
        { provide: ConfigService, useValue: createConfigMock({ MAIL_REPLY_MATCH_WINDOW_MS: 1_209_600_000 }) },
        { provide: QueueAddLimitService, useValue: queueAddLimit }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(MailReplyDecisionService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('match', () => {
    const input = { company: null, position: null, senderName: null, senderDomain: 'talent.northwind.example', receivedAt: RECEIVED_AT };

    it('looks among the applications opened up to a day after the e-mail — the owner presses Applied after the confirmation', async () => {
      await subjectUnderTest.match(input);

      expect(jobMailMessages.findReplyCandidates).toHaveBeenCalledWith(new Date('2026-11-26T12:00:00Z'));
    });

    it('ties by the company the sender domain learned, looked up by the domain the company registered', async () => {
      jobMailMessages.findLearnedCompany.mockResolvedValue('northwind');

      const match = await subjectUnderTest.match(input);

      expect(jobMailMessages.findLearnedCompany).toHaveBeenCalledWith('northwind.example');
      expect(match.application?.applicationId).toBe(4);
    });

    it('never looks up a shared domain', async () => {
      const match = await subjectUnderTest.match({ ...input, senderDomain: 'mail.linkedin.com' });

      expect(jobMailMessages.findLearnedCompany).not.toHaveBeenCalled();
      expect(match.application).toBeNull();
    });

    it('tells two applications apart by the window of MAIL_REPLY_MATCH_WINDOW_MS', async () => {
      jobMailMessages.findReplyCandidates.mockResolvedValue([
        candidate(),
        candidate({ applicationId: 5, vacancyId: 50, appliedAt: new Date('2026-11-10T12:00:01Z') }),
        candidate({ applicationId: 6, vacancyId: 60, appliedAt: new Date('2026-11-11T12:00:01Z') })
      ]);

      const match = await subjectUnderTest.match({ ...input, company: 'Northwind', receivedAt: new Date('2026-11-25T12:00:00Z') });

      expect(match.fitting).toHaveLength(3);
      expect(match.application).toBeNull();

      jobMailMessages.findReplyCandidates.mockResolvedValue([
        candidate(),
        candidate({ applicationId: 5, vacancyId: 50, appliedAt: new Date('2026-11-10T12:00:00Z') })
      ]);

      await expect(subjectUnderTest.match({ ...input, company: 'Northwind' })).resolves.toMatchObject({
        application: { applicationId: 4 }
      });
    });
  });

  describe('companyApplications', () => {
    const fromCompany = candidate({ vacancyURL: 'https://careers.northwind.example/jobs/7' });

    it('gives an e-mail the application of the company of its sender domain, from one query up to a day after the latest', async () => {
      jobMailMessages.findReplyCandidates.mockResolvedValue([fromCompany]);

      const found = await subjectUnderTest.companyApplications([
        headers(),
        headers({ providerId: '8', senderAddress: 'news@contoso.example', receivedAt: new Date('2026-11-27T12:00:00Z') })
      ]);

      expect(found).toEqual([4, null]);
      expect(jobMailMessages.findReplyCandidates).toHaveBeenCalledTimes(1);
      expect(jobMailMessages.findReplyCandidates).toHaveBeenCalledWith(new Date('2026-11-28T12:00:00Z'));
    });

    it('takes an application opened within a day after the e-mail, never later', async () => {
      jobMailMessages.findReplyCandidates.mockResolvedValue([
        { ...fromCompany, appliedAt: new Date('2026-11-26T12:00:00Z') },
        { ...fromCompany, applicationId: 5, appliedAt: new Date('2026-11-26T12:00:01Z') }
      ]);

      await expect(subjectUnderTest.companyApplications([headers()])).resolves.toEqual([4]);

      jobMailMessages.findReplyCandidates.mockResolvedValue([{ ...fromCompany, appliedAt: new Date('2026-11-26T12:00:01Z') }]);

      await expect(subjectUnderTest.companyApplications([headers()])).resolves.toEqual([null]);
    });

    it('never takes a shared sender domain for a company', async () => {
      jobMailMessages.findReplyCandidates.mockResolvedValue([fromCompany]);

      await expect(subjectUnderTest.companyApplications([headers({ senderAddress: 'someone@gmail.com' })])).resolves.toEqual([null]);
    });

    it('asks no applications without e-mails', async () => {
      await expect(subjectUnderTest.companyApplications([])).resolves.toEqual([]);
      expect(jobMailMessages.findReplyCandidates).not.toHaveBeenCalled();
      expect(jobMailMessages.findRepliedDomains).not.toHaveBeenCalled();
      expect(jobMailMessages.findLearnedCompanies).not.toHaveBeenCalled();
    });

    describe('a vacancy whose links name no company domain — from a job alert', () => {
      const fromAlert = candidate({ vacancyURL: 'https://www.linkedin.com/jobs/view/7/', sourceURL: 'mailto:@linkedin.com' });

      beforeEach(() => {
        jobMailMessages.findReplyCandidates.mockResolvedValue([fromAlert, { ...fromAlert, applicationId: 5, companyKey: 'contoso' }]);
      });

      it('knows nothing of the sender by the links alone', async () => {
        await expect(subjectUnderTest.companyApplications([headers()])).resolves.toEqual([null]);
      });

      it('gives the application a reply from the same registered domain was tied to, and reads the domains once', async () => {
        jobMailMessages.findRepliedDomains.mockResolvedValue([{ applicationId: 4, senderDomain: 'talent.northwind.example' }]);

        await expect(subjectUnderTest.companyApplications([headers(), headers({ providerId: '8' })])).resolves.toEqual([4, 4]);
        expect(jobMailMessages.findRepliedDomains).toHaveBeenCalledTimes(1);
        expect(jobMailMessages.findRepliedDomains).toHaveBeenCalledWith([4, 5]);
      });

      it('gives no application a reply from another domain was tied to', async () => {
        jobMailMessages.findRepliedDomains.mockResolvedValue([{ applicationId: 4, senderDomain: 'contoso.example' }]);

        await expect(subjectUnderTest.companyApplications([headers()])).resolves.toEqual([null]);
      });

      it('gives the application of the company the owner taught the domain, asking for the registered domain', async () => {
        jobMailMessages.findLearnedCompanies.mockResolvedValue(new Map([['contoso.example', 'contoso']]));

        await expect(subjectUnderTest.companyApplications([headers({ senderAddress: 'hr@jobs.contoso.example' })])).resolves.toEqual([5]);
        expect(jobMailMessages.findLearnedCompanies).toHaveBeenCalledWith(['contoso.example']);
      });

      it('never takes a shared domain, even one a reply came from or one learned', async () => {
        jobMailMessages.findRepliedDomains.mockResolvedValue([{ applicationId: 4, senderDomain: 'greenhouse-mail.io' }]);
        jobMailMessages.findLearnedCompanies.mockResolvedValue(new Map([['greenhouse-mail.io', 'northwind']]));

        await expect(subjectUnderTest.companyApplications([headers({ senderAddress: 'no-reply@greenhouse-mail.io' })])).resolves.toEqual([
          null
        ]);
        expect(jobMailMessages.findLearnedCompanies).toHaveBeenCalledWith([]);
      });

      it('never takes an application opened later than a day after the e-mail, even one its domain replied to', async () => {
        jobMailMessages.findReplyCandidates.mockResolvedValue([{ ...fromAlert, appliedAt: new Date('2026-11-26T12:00:01Z') }]);
        jobMailMessages.findRepliedDomains.mockResolvedValue([{ applicationId: 4, senderDomain: 'northwind.example' }]);

        await expect(subjectUnderTest.companyApplications([headers()])).resolves.toEqual([null]);
      });
    });
  });

  describe('findUnmatched', () => {
    it('gives each reply the applications that fit it, from one query, those opened after it left out', async () => {
      jobMailMessages.findUnmatched.mockResolvedValue({
        total: 2,
        replies: [stored(), stored({ jobMailMessageId: 8, receivedAt: new Date('2026-11-15T12:00:00Z') })]
      });

      const result = await subjectUnderTest.findUnmatched();

      expect(jobMailMessages.findReplyCandidates).toHaveBeenCalledTimes(1);
      expect(jobMailMessages.findReplyCandidates).toHaveBeenCalledWith(new Date('2026-11-26T12:00:00Z'));
      expect(result.total).toBe(2);
      expect(result.replies.map(reply => reply.fitting.map(fitting => fitting.applicationId))).toEqual([[4], []]);
    });

    it('asks no applications when no reply waits', async () => {
      jobMailMessages.findUnmatched.mockResolvedValue({ total: 0, replies: [] });

      await expect(subjectUnderTest.findUnmatched()).resolves.toEqual({ total: 0, replies: [] });
      expect(jobMailMessages.findReplyCandidates).not.toHaveBeenCalled();
    });
  });

  it('counts the replies that wait', async () => {
    jobMailMessages.countUnmatched.mockResolvedValue(3);

    await expect(subjectUnderTest.countUnmatched()).resolves.toBe(3);
  });

  describe('bind', () => {
    it('writes the status into the application of the vacancy, marks the reply tied by the owner, and learns the domain', async () => {
      await expect(subjectUnderTest.bind(9, 40)).resolves.toBe('done');

      expect(applications.findByVacancy).toHaveBeenCalledWith(40);
      expect(applicationService.addEvent).toHaveBeenCalledWith({
        applicationId: 4,
        status: 'interview',
        at: '2026-11-25',
        note: 'Invited to a call (2026-12-01)',
        source: 'mail',
        jobMailMessageId: 9,
        unview: true
      });
      expect(jobMailMessages.decide).toHaveBeenCalledWith(9, { status: 'processed', applicationId: 4, byOwner: true, archiveDue: true });
      expect(jobMailMessages.learnCompany).toHaveBeenCalledWith('northwind.example', 'northwind');
    });

    it('never learns a shared domain', async () => {
      jobMailMessages.findReply.mockResolvedValue(stored({ senderDomain: 'greenhouse-mail.io' }));

      await subjectUnderTest.bind(9, 40);

      expect(jobMailMessages.learnCompany).not.toHaveBeenCalled();
    });

    it.each([
      ['no such reply', undefined, 'not_found'],
      ['a reply tied already', stored({ status: JobMailMessageStatusEnum.PROCESSED }), 'decided'],
      ['a reply set aside', stored({ status: JobMailMessageStatusEnum.DISMISSED }), 'decided']
    ])('refuses %s', async (_case, reply, result) => {
      jobMailMessages.findReply.mockResolvedValue(reply);

      await expect(subjectUnderTest.bind(9, 40)).resolves.toBe(result);
      expect(applicationService.addEvent).not.toHaveBeenCalled();
      expect(jobMailMessages.decide).not.toHaveBeenCalled();
    });

    it('refuses a vacancy without an application', async () => {
      applications.findByVacancy.mockResolvedValue(undefined);

      await expect(subjectUnderTest.bind(9, 41)).resolves.toBe('not_applied');
      expect(jobMailMessages.decide).not.toHaveBeenCalled();
    });
  });

  describe('bindByURL', () => {
    const url = 'https://jobs.board.example/northwind/8';

    it('ties the reply while Redis is gone', async () => {
      passQueueAddLimit(queueAddLimit);
      events.queueExtraction.mockImplementation(async () => new Promise<never>(() => undefined));

      await expect(subjectUnderTest.bindByURL(9, 'https://jobs.board.example/northwind/7')).resolves.toBe('done');

      expect(events.queueExtraction).toHaveBeenCalledWith([40], { force: true });
    });

    it('adds the vacancy of the link, opens its application on the day of the reply, reads its page and ties the reply', async () => {
      await expect(subjectUnderTest.bindByURL(9, url)).resolves.toBe('done');

      expect(manualVacancies.findOrCreate).toHaveBeenCalledWith({ url, title: url, company: 'Northwind' });
      expect(applicationService.open).toHaveBeenCalledWith(40, { appliedAt: RECEIVED_AT });
      expect(events.queueExtraction).toHaveBeenCalledWith([40], { force: true });
      expect(applications.findByVacancy).toHaveBeenCalledWith(40);
      expect(jobMailMessages.decide).toHaveBeenCalledWith(9, { status: 'processed', applicationId: 4, byOwner: true, archiveDue: true });
    });

    it('names the vacancy by the position of the reply, and the company by the sender domain when the reply names none', async () => {
      jobMailMessages.findReply.mockResolvedValue(stored({ company: null, position: 'Platform Engineer' }));

      await subjectUnderTest.bindByURL(9, url);

      expect(manualVacancies.findOrCreate).toHaveBeenCalledWith({ url, title: 'Platform Engineer', company: 'talent.northwind.example' });
    });

    it('reads no page of a vacancy known already', async () => {
      manualVacancies.findOrCreate.mockResolvedValue({ vacancyId: 40, created: false });

      await expect(subjectUnderTest.bindByURL(9, url)).resolves.toBe('done');

      expect(applicationService.open).toHaveBeenCalledWith(40, { appliedAt: RECEIVED_AT });
      expect(events.queueExtraction).not.toHaveBeenCalled();
    });

    it.each([
      ['no such reply', undefined, 'not_found'],
      ['a reply tied already', stored({ status: JobMailMessageStatusEnum.PROCESSED }), 'decided'],
      ['a reply set aside', stored({ status: JobMailMessageStatusEnum.DISMISSED }), 'decided']
    ])('refuses %s and adds no vacancy', async (_case, reply, result) => {
      jobMailMessages.findReply.mockResolvedValue(reply);

      await expect(subjectUnderTest.bindByURL(9, url)).resolves.toBe(result);
      expect(manualVacancies.findOrCreate).not.toHaveBeenCalled();
      expect(applicationService.open).not.toHaveBeenCalled();
      expect(jobMailMessages.decide).not.toHaveBeenCalled();
    });
  });

  describe('dismiss', () => {
    it('sets the reply aside by the owner, to be archived', async () => {
      await expect(subjectUnderTest.dismiss(9)).resolves.toBe('done');

      expect(jobMailMessages.decide).toHaveBeenCalledWith(9, { status: 'dismissed', applicationId: null, byOwner: true, archiveDue: true });
    });

    it.each([
      ['no such reply', undefined, 'not_found'],
      ['a reply tied already', stored({ status: JobMailMessageStatusEnum.PROCESSED }), 'decided']
    ])('refuses %s', async (_case, reply, result) => {
      jobMailMessages.findReply.mockResolvedValue(reply);

      await expect(subjectUnderTest.dismiss(9)).resolves.toBe(result);
      expect(jobMailMessages.decide).not.toHaveBeenCalled();
    });
  });

  describe('unbind', () => {
    beforeEach(() => {
      jobMailMessages.findReply.mockResolvedValue(stored({ status: JobMailMessageStatusEnum.PROCESSED, applicationId: 4 }));
    });

    it('takes the status out of the history, lets the reply wait for the owner, and forgets the domain', async () => {
      await expect(subjectUnderTest.unbind(9)).resolves.toBe('done');

      expect(applicationService.removeMailEvent).toHaveBeenCalledWith(9);
      expect(jobMailMessages.decide).toHaveBeenCalledWith(9, {
        status: 'unmatched',
        applicationId: null,
        byOwner: true,
        archiveDue: false
      });
      expect(jobMailMessages.forgetCompany).toHaveBeenCalledWith('northwind.example', 'northwind');
    });

    it.each([
      ['no such reply', undefined, 'not_found'],
      ['a reply that waits', stored(), 'decided'],
      ['a reply set aside', stored({ status: JobMailMessageStatusEnum.DISMISSED }), 'decided'],
      ['a reply tied to nothing', stored({ status: JobMailMessageStatusEnum.PROCESSED, applicationId: null }), 'decided']
    ])('refuses %s', async (_case, reply, result) => {
      jobMailMessages.findReply.mockResolvedValue(reply);

      await expect(subjectUnderTest.unbind(9)).resolves.toBe(result);
      expect(applicationService.removeMailEvent).not.toHaveBeenCalled();
    });
  });

  describe('retryUnmatched', () => {
    it('ties a reply an application fits now, to be archived, and tells the owner', async () => {
      await expect(subjectUnderTest.retryUnmatched(false)).resolves.toBe(1);

      expect(applicationService.addEvent).toHaveBeenCalledWith(expect.objectContaining({ applicationId: 4, jobMailMessageId: 9 }));
      expect(jobMailMessages.decide).toHaveBeenCalledWith(9, { status: 'processed', applicationId: 4, byOwner: false, archiveDue: true });
      expect(events.mailReplied).toHaveBeenCalledWith({
        job_mail_message_id: 9,
        mail_status: 'processed',
        kind: 'interview',
        status: 'interview',
        company: 'Northwind',
        summary: 'Invited to a call',
        event_date: '2026-12-01',
        vacancy_id: 40,
        fitting_vacancy_ids: []
      });
    });

    it('never touches a reply the owner decided about', async () => {
      jobMailMessages.findUnmatched.mockResolvedValue({ total: 1, replies: [stored({ byOwner: true })] });

      await expect(subjectUnderTest.retryUnmatched(false)).resolves.toBe(0);
      expect(jobMailMessages.findReplyCandidates).not.toHaveBeenCalled();
      expect(jobMailMessages.decide).not.toHaveBeenCalled();
    });

    it('leaves a reply that still fits no single application', async () => {
      jobMailMessages.findReplyCandidates.mockResolvedValue([candidate(), candidate({ applicationId: 5, vacancyId: 50 })]);

      await expect(subjectUnderTest.retryUnmatched(false)).resolves.toBe(0);
      expect(jobMailMessages.decide).not.toHaveBeenCalled();
    });

    it('tells the owner nothing while the mailbox is read again', async () => {
      await subjectUnderTest.retryUnmatched(true);

      expect(events.mailReplied).not.toHaveBeenCalled();
    });

    it('counts no status when the application is gone before the event is written', async () => {
      applicationService.addEvent.mockResolvedValue(false);

      await subjectUnderTest.retryUnmatched(false);

      expect(events.mailReplied).toHaveBeenCalledWith(expect.objectContaining({ status: null }));
    });
  });
});
