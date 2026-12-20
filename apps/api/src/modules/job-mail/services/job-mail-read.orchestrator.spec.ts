import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ApplicationStatusEnum,
  JobMailKindEnum,
  JobMailMessageStatusEnum,
  JobMailProviderEnum,
  RoleFamilyEnum,
  SeniorityLevelEnum,
  SourceFetchModeEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { PipelineMetrics } from '../../metrics/services/pipeline.metrics.js';
import type { IListedPosition } from '../../search/interfaces/listed-position.interface.js';
import type { SourceRowType } from '../../search/interfaces/source-row.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import { ListingExtractionService } from '../../search/services/listing-extraction.service.js';
import { ProfilePreferencesService } from '../../search/services/profile-preferences.service.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { JobMailArchiveEnum } from '../enums/job-mail-archive.enum.js';
import type { IJobMailHeaders, IJobMailMessage } from '../interfaces/job-mail-message.interface.js';
import type { IJobMailProvider, IJobMailbox } from '../interfaces/job-mail-provider.interface.js';
import { JobMailMessageRepository } from '../repositories/job-mail-message.repository.js';
import { JobMailProviderRegistry } from './job-mail-provider.registry.js';
import { JobMailReadOrchestrator } from './job-mail-read.orchestrator.js';
import { JobMailTriageService } from './job-mail-triage.service.js';
import { MailReplyDecisionService } from './mail-reply-decision.service.js';
import { MailReplyOrchestrator } from './mail-reply.orchestrator.js';

/**
 * The moment the tests run at
 *
 * @type {Date}
 */
const NOW = new Date('2026-11-24T12:00:00Z');

/**
 * Body of a job alert: two vacancies, one service link
 *
 * @type {string}
 */
const ALERT_HTML =
  '<table><tr><td><a href="https://jobs.example.com/job/7?utm_source=alert">Backend Developer</a></td></tr>' +
  '<tr><td><a href="https://jobs.example.com/job/8">QA Engineer</a></td></tr>' +
  '<tr><td><a href="https://jobs.example.com/unsubscribe?t=1">Unsubscribe</a></td></tr></table>';

/**
 * Source of the sender domain of the job alerts
 *
 * @type {SourceRowType}
 */
const SOURCE = {
  source_id: 25,
  source_name: 'jobs.example.com',
  source_url: 'mailto:@jobs.example.com',
  source_fetch_mode: SourceFetchModeEnum.JOB_MAIL,
  source_is_active: true
} as SourceRowType;

/**
 * A position the LLM picked from the alert
 *
 * @type {IListedPosition}
 */
const BACKEND: IListedPosition = {
  url: 'https://jobs.example.com/job/7',
  title: 'Backend Developer',
  company: 'Northwind',
  country: 'IL',
  city: 'Haifa',
  workMode: WorkModeEnum.HYBRID,
  roleFamily: RoleFamilyEnum.BACKEND,
  level: SeniorityLevelEnum.SENIOR
};

/**
 * A position no profile searches
 *
 * @type {IListedPosition}
 */
const QA: IListedPosition = { ...BACKEND, url: 'https://jobs.example.com/job/8', title: 'QA Engineer', roleFamily: RoleFamilyEnum.QA };

/**
 * Headers of a fictional e-mail
 *
 * @param {number} uid
 * @param {Partial<IJobMailHeaders>} changes
 *
 * @returns {IJobMailHeaders}
 */
function headers(uid: number, changes: Partial<IJobMailHeaders> = {}): IJobMailHeaders {
  return {
    providerId: `7:${uid}`,
    messageKey: `<mail-${uid}@example.com>`,
    senderName: 'Northwind Careers',
    senderAddress: 'alerts@jobs.example.com',
    subject: 'Backend Developer and 1 more job',
    receivedAt: new Date(NOW.getTime() - uid * 60_000),
    ...changes
  };
}

/**
 * The e-mail with its body
 *
 * @param {IJobMailHeaders} jobMail
 * @param {string | null} html
 * @param {string | null} [text]
 *
 * @returns {IJobMailMessage}
 */
function withBody(jobMail: IJobMailHeaders, html: string | null = ALERT_HTML, text: string | null = null): IJobMailMessage {
  return { ...jobMail, html, text };
}

/**
 * Plain text of a LinkedIn job alert: two cards between lines of dashes
 *
 * @type {string}
 */
const LINKEDIN_TEXT = [
  'Your job alert for Backend Developer',
  '---------------------------------------------------------',
  'Senior Backend Engineer',
  'Example Systems - Israel',
  'Haifa',
  '',
  'This company is actively hiring',
  'View job: https://www.linkedin.com/comm/jobs/view/4100000001/?trackingId=abc&trk=eml',
  '---------------------------------------------------------',
  'QA Engineer',
  'Sample Labs',
  'Tel Aviv-Yafo (Hybrid)',
  'View job: https://www.linkedin.com/comm/jobs/view/4100000002/?trk=eml',
  '---------------------------------------------------------',
  'See all jobs: https://www.linkedin.com/comm/jobs/search/'
].join('\n');

describe('JobMailReadOrchestrator (unit)', () => {
  let metrics: DeepMocked<PipelineMetrics>;
  let moduleFixture: TestingModule;
  let subjectUnderTest: JobMailReadOrchestrator;
  let triage: DeepMocked<JobMailTriageService>;
  let replies: DeepMocked<MailReplyOrchestrator>;
  let decisions: DeepMocked<MailReplyDecisionService>;
  let listing: DeepMocked<ListingExtractionService>;
  let preferences: DeepMocked<ProfilePreferencesService>;
  let events: DeepMocked<PipelineEventsService>;
  let jobMailMessages: DeepMocked<JobMailMessageRepository>;
  let sources: DeepMocked<SourceRepository>;
  let vacancies: DeepMocked<VacancyRepository>;
  let provider: DeepMocked<IJobMailProvider>;
  let jobMailbox: DeepMocked<IJobMailbox>;

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    triage = createMock<JobMailTriageService>();
    replies = createMock<MailReplyOrchestrator>();
    decisions = createMock<MailReplyDecisionService>();
    decisions.retryUnmatched.mockResolvedValue(0);
    decisions.companyApplications.mockImplementation(jobMails => Promise.resolve(jobMails.map(() => null)));
    listing = createMock<ListingExtractionService>();
    preferences = createMock<ProfilePreferencesService>();
    events = createMock<PipelineEventsService>();
    jobMailMessages = createMock<JobMailMessageRepository>();
    sources = createMock<SourceRepository>();
    vacancies = createMock<VacancyRepository>();
    provider = createMock<IJobMailProvider>();
    jobMailbox = createMock<IJobMailbox>();

    const registry = createMock<JobMailProviderRegistry>();

    registry.findOne.mockReturnValue(provider);
    provider.isConfigured.mockReturnValue(true);
    provider.open.mockResolvedValue(jobMailbox);
    jobMailbox.listHeaders.mockResolvedValue([headers(1)]);
    jobMailbox.fetchMessage.mockImplementation(jobMail => Promise.resolve(withBody(jobMail)));
    jobMailbox.archive.mockResolvedValue(JobMailArchiveEnum.MOVED);
    jobMailMessages.findKnown.mockResolvedValue(new Map());
    jobMailMessages.findArchiveDue.mockResolvedValue([]);
    replies.read.mockResolvedValue({ processed: true, matched: true, status: ApplicationStatusEnum.RESPONDED, archive: true });
    triage.classify.mockImplementation(jobMails => Promise.resolve(jobMails.map(() => JobMailKindEnum.JOB_ALERT)));
    sources.findByURL.mockResolvedValue(SOURCE);
    sources.findOne.mockResolvedValue(SOURCE);
    listing.classify.mockResolvedValue({ positions: [BACKEND, QA], notPostings: [] });
    preferences.findAll.mockResolvedValue([
      { name: 'developer', preferences: { role_families: [RoleFamilyEnum.BACKEND], places: [], excluded_companies: [] } }
    ]);
    vacancies.findKnown.mockResolvedValue([]);
    vacancies.applyScan.mockResolvedValue({
      created: [
        { vacancyId: 10, stage: VacancyStageEnum.LISTED },
        { vacancyId: 11, stage: VacancyStageEnum.SKIPPED }
      ],
      updated: [],
      closedIds: []
    });
    metrics = createMock<PipelineMetrics>();
    moduleFixture = await Test.createTestingModule({
      providers: [
        JobMailReadOrchestrator,
        { provide: JobMailTriageService, useValue: triage },
        { provide: PipelineMetrics, useValue: metrics },
        { provide: MailReplyOrchestrator, useValue: replies },
        { provide: MailReplyDecisionService, useValue: decisions },
        { provide: ListingExtractionService, useValue: listing },
        { provide: ProfilePreferencesService, useValue: preferences },
        { provide: PipelineEventsService, useValue: events },
        { provide: JobMailMessageRepository, useValue: jobMailMessages },
        { provide: SourceRepository, useValue: sources },
        { provide: VacancyRepository, useValue: vacancies },
        { provide: JobMailProviderRegistry, useValue: registry },
        {
          provide: ConfigService,
          useValue: createConfigMock({
            JOB_MAIL_PROVIDER: JobMailProviderEnum.IMAP,
            JOB_MAIL_LOOKBACK_MS: 86_400_000,
            JOB_MAIL_MAX_MESSAGES: 100,
            JOB_MAIL_IMAP_DONE_MAILBOX: 'Jobs/Done',
            VACANCY_RECHECK_MS: 86_400_000,
            LISTING_MAX_LINKS: 500
          })
        }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(JobMailReadOrchestrator);
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('isEnabled asks the provider of JOB_MAIL_PROVIDER', () => {
    expect(subjectUnderTest.isEnabled()).toBe(true);

    provider.isConfigured.mockReturnValue(false);

    expect(subjectUnderTest.isEnabled()).toBe(false);
  });

  describe('read', () => {
    it('does not fetch the alert of a sender switched off since the e-mails were classified', async () => {
      sources.findOne.mockResolvedValue({ ...SOURCE, source_is_active: false });

      await subjectUnderTest.read();

      expect(jobMailbox.fetchMessage).not.toHaveBeenCalled();
      expect(listing.classify).not.toHaveBeenCalled();
      expect(jobMailMessages.save).toHaveBeenCalledWith(
        expect.objectContaining({ job_mail_message_status: JobMailMessageStatusEnum.IGNORED, source_id: 25 })
      );
      expect(jobMailbox.archive).not.toHaveBeenCalled();
    });

    it('reads a job alert like a listing: links, LLM, screen, vacancies, extraction — closes nothing, archives the e-mail', async () => {
      const summary = await subjectUnderTest.read();

      expect(provider.open).toHaveBeenCalledWith(true);
      expect(jobMailbox.listHeaders).toHaveBeenCalledWith(new Date('2026-11-23T12:00:00Z'), 100);
      expect(listing.classify).toHaveBeenCalledWith(
        'mailto:@jobs.example.com',
        [
          expect.objectContaining({ url: 'https://jobs.example.com/job/7', text: 'Backend Developer' }),
          expect.objectContaining({ url: 'https://jobs.example.com/job/8', text: 'QA Engineer' })
        ],
        undefined,
        false
      );

      const [plan] = vacancies.applyScan.mock.calls[0] ?? [];

      expect(plan?.closeIds).toEqual([]);
      expect(
        plan?.inserts.map(insert => [insert.source_id, insert.vacancy_title, insert.vacancy_stage, insert.vacancy_skip_reason])
      ).toEqual([
        [25, 'Backend Developer', VacancyStageEnum.LISTED, null],
        [25, 'QA Engineer', VacancyStageEnum.SKIPPED, 'role qa is not searched']
      ]);
      expect(events.queueExtraction).toHaveBeenCalledWith([10], { sourceId: 25 });
      expect(jobMailMessages.save).toHaveBeenCalledWith({
        job_mail_message_key: '<mail-1@example.com>',
        job_mail_message_provider: JobMailProviderEnum.IMAP,
        job_mail_message_provider_id: '7:1',
        job_mail_message_sender_domain: 'jobs.example.com',
        job_mail_message_received_at: headers(1).receivedAt,
        job_mail_message_kind: JobMailKindEnum.JOB_ALERT,
        job_mail_message_status: JobMailMessageStatusEnum.PROCESSED,
        source_id: 25,
        job_mail_message_links: 2,
        job_mail_message_positions: 2,
        job_mail_message_created: 2
      });
      expect(jobMailbox.archive).toHaveBeenCalledWith(headers(1));
      expect(summary).toEqual({
        since: new Date('2026-11-23T12:00:00Z'),
        mails: 1,
        fresh: 1,
        alerts: 1,
        failed: 0,
        positions: 2,
        created: 2,
        queued: 1,
        replies: 0,
        matched: 0,
        statuses: 0,
        tied: 0,
        archived: 1
      });
      expect(events.mailReplayed).not.toHaveBeenCalled();
      expect(jobMailbox.close).toHaveBeenCalledTimes(1);
    });

    it('takes the width of the window from the options', async () => {
      await subjectUnderTest.read({ hours: 72 });

      expect(jobMailbox.listHeaders).toHaveBeenCalledWith(new Date('2026-11-21T12:00:00Z'), 100);
    });

    it('never reads an e-mail twice: the known keys reach neither the LLM nor the mailbox', async () => {
      jobMailMessages.findKnown.mockResolvedValue(
        new Map([['<mail-1@example.com>', { kind: JobMailKindEnum.OTHER, status: JobMailMessageStatusEnum.IGNORED }]])
      );

      const summary = await subjectUnderTest.read();

      expect(jobMailMessages.findKnown).toHaveBeenCalledWith(['<mail-1@example.com>']);
      expect(triage.classify).toHaveBeenCalledWith([]);
      expect(jobMailbox.fetchMessage).not.toHaveBeenCalled();
      expect(preferences.findAll).not.toHaveBeenCalled();
      expect(summary).toMatchObject({ mails: 1, fresh: 0, alerts: 0 });
    });

    it('records any other kind as ignored without fetching its body, and leaves it in the folder', async () => {
      triage.classify.mockResolvedValue([JobMailKindEnum.OTHER]);

      const summary = await subjectUnderTest.read();

      expect(jobMailbox.fetchMessage).not.toHaveBeenCalled();
      expect(sources.findByURL).not.toHaveBeenCalled();
      expect(jobMailMessages.save).toHaveBeenCalledWith(
        expect.objectContaining({ job_mail_message_kind: 'other', job_mail_message_status: 'ignored' })
      );
      expect(jobMailbox.archive).not.toHaveBeenCalled();
      expect(summary.archived).toBe(0);
      expect(metrics.recordMail).toHaveBeenCalledExactlyOnceWith(JobMailKindEnum.OTHER);
    });

    it('reads an other e-mail as a reply when its sender writes for the company of an application', async () => {
      jobMailbox.listHeaders.mockResolvedValue([headers(1, { senderAddress: 'no-reply@northwind.example' }), headers(2)]);
      triage.classify.mockResolvedValue([JobMailKindEnum.OTHER, JobMailKindEnum.OTHER]);
      decisions.companyApplications.mockResolvedValue([4, null]);

      await subjectUnderTest.read();

      expect(decisions.companyApplications).toHaveBeenCalledWith([headers(1, { senderAddress: 'no-reply@northwind.example' }), headers(2)]);
      expect(replies.read).toHaveBeenCalledTimes(1);
      expect(replies.read).toHaveBeenCalledWith(
        expect.objectContaining({ headers: headers(1, { senderAddress: 'no-reply@northwind.example' }) })
      );
      expect(jobMailMessages.save).toHaveBeenCalledTimes(1);
      expect(jobMailMessages.save).toHaveBeenCalledWith(
        expect.objectContaining({ job_mail_message_key: '<mail-2@example.com>', job_mail_message_status: 'ignored' })
      );
    });

    it('asks applications only for the other e-mails — a job alert of the same company stays a job alert', async () => {
      jobMailbox.listHeaders.mockResolvedValue([headers(1), headers(2)]);
      triage.classify.mockResolvedValue([JobMailKindEnum.JOB_ALERT, JobMailKindEnum.RECRUITER]);

      await subjectUnderTest.read();

      expect(decisions.companyApplications).toHaveBeenCalledWith([]);
      expect(replies.read).toHaveBeenCalledTimes(1);
      expect(vacancies.applyScan).toHaveBeenCalledTimes(1);
    });

    it('hands a reply to the reply step with its row and archives it once read', async () => {
      jobMailbox.listHeaders.mockResolvedValue([headers(1, { senderAddress: 'hr@agency.example.org' })]);
      triage.classify.mockResolvedValue([JobMailKindEnum.RECRUITER]);

      const summary = await subjectUnderTest.read();

      expect(replies.read).toHaveBeenCalledWith({
        jobMailbox,
        headers: headers(1, { senderAddress: 'hr@agency.example.org' }),
        row: expect.objectContaining({
          job_mail_message_key: '<mail-1@example.com>',
          job_mail_message_sender_domain: 'agency.example.org',
          job_mail_message_kind: 'recruiter',
          job_mail_message_status: 'processed'
        }) as unknown,
        replay: false
      });
      expect(sources.findByURL).not.toHaveBeenCalled();
      expect(jobMailbox.archive).toHaveBeenCalledTimes(1);
      expect(events.mailReplayed).not.toHaveBeenCalled();
      expect(summary).toMatchObject({ alerts: 0, replies: 1, matched: 1, statuses: 1, failed: 0, archived: 1 });
    });

    it('archives a reply set aside, and leaves in the folder one waiting for the owner and one that failed', async () => {
      jobMailbox.listHeaders.mockResolvedValue([headers(1), headers(2), headers(3)]);
      triage.classify.mockResolvedValue([JobMailKindEnum.RECRUITER, JobMailKindEnum.RECRUITER, JobMailKindEnum.RECRUITER]);
      replies.read
        .mockResolvedValueOnce({ processed: true, matched: false, status: null, archive: true })
        .mockResolvedValueOnce({ processed: true, matched: false, status: null, archive: false })
        .mockResolvedValueOnce({ processed: false, matched: false, status: null, archive: false });

      const summary = await subjectUnderTest.read();

      expect(jobMailbox.archive).toHaveBeenCalledTimes(1);
      expect(jobMailbox.archive).toHaveBeenCalledWith(headers(1));
      expect(summary).toMatchObject({ replies: 2, matched: 0, statuses: 0, failed: 1, archived: 1 });
    });

    it('tries the replies left in the inbox again and counts the ones tied', async () => {
      decisions.retryUnmatched.mockResolvedValue(2);

      const summary = await subjectUnderTest.read();

      expect(decisions.retryUnmatched).toHaveBeenCalledWith(false);
      expect(summary).toMatchObject({ tied: 2 });
    });

    it('archives the replies decided since, found by their Message-ID, and clears the mark of one no longer there', async () => {
      jobMailMessages.findArchiveDue.mockResolvedValue([
        { jobMailMessageId: 5, messageKey: '<mail-5@example.com>', providerId: '7:5' },
        { jobMailMessageId: 6, messageKey: '<mail-6@example.com>', providerId: '7:6' }
      ]);
      jobMailbox.findByKey.mockImplementation(key => Promise.resolve(key === '<mail-5@example.com>' ? headers(5) : undefined));

      const summary = await subjectUnderTest.read();

      expect(jobMailbox.archive).toHaveBeenCalledWith(headers(5));
      expect(jobMailMessages.clearArchiveDue.mock.calls.map(([id]) => id)).toEqual([5, 6]);
      expect(summary).toMatchObject({ archived: 2 });
    });

    it('keeps the mark of a decided reply the mailbox refused to archive, for the next reading', async () => {
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      jobMailbox.listHeaders.mockResolvedValue([]);
      jobMailMessages.findArchiveDue.mockResolvedValue([{ jobMailMessageId: 5, messageKey: '<mail-5@example.com>', providerId: '7:5' }]);
      jobMailbox.findByKey.mockResolvedValue(headers(5));
      jobMailbox.archive.mockRejectedValue(new Error('JOB_MAIL_ARCHIVE_FAILED: no such folder'));

      await subjectUnderTest.read();

      expect(jobMailMessages.clearArchiveDue).not.toHaveBeenCalled();
    });

    it('never searches the mailbox for an e-mail without a Message-ID, and clears its mark', async () => {
      jobMailbox.listHeaders.mockResolvedValue([]);
      jobMailMessages.findArchiveDue.mockResolvedValue([{ jobMailMessageId: 5, messageKey: 'imap:7:5', providerId: '7:5' }]);

      await subjectUnderTest.read();

      expect(jobMailbox.findByKey).not.toHaveBeenCalled();
      expect(jobMailMessages.clearArchiveDue).toHaveBeenCalledWith(5);
    });

    it('warns when the mailbox refuses to archive, and goes on', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      jobMailbox.archive.mockRejectedValue(new Error('JOB_MAIL_ARCHIVE_FAILED: no such folder'));

      const summary = await subjectUnderTest.read();

      expect(warn).toHaveBeenCalledWith({ message: 'Job mail not archived', provider_id: '7:1', code: 'JOB_MAIL_ARCHIVE_FAILED' });
      expect(summary).toMatchObject({ alerts: 1, archived: 0 });
    });

    it('warns when the server only marked the e-mail, without moving it', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      jobMailbox.archive.mockResolvedValue(JobMailArchiveEnum.SEEN_NO_MOVE);

      await expect(subjectUnderTest.read()).resolves.toMatchObject({ archived: 1 });
      expect(warn).toHaveBeenCalledWith({ message: 'Job mail not moved: the server has no MOVE', provider_id: '7:1' });
    });

    it('records the alert of a source the owner switched off as ignored, with its source, without fetching it', async () => {
      sources.findByURL.mockResolvedValue({ ...SOURCE, source_is_active: false });

      const summary = await subjectUnderTest.read();

      expect(jobMailbox.fetchMessage).not.toHaveBeenCalled();
      expect(jobMailMessages.save).toHaveBeenCalledWith(
        expect.objectContaining({
          source_id: 25,
          job_mail_message_kind: JobMailKindEnum.JOB_ALERT,
          job_mail_message_status: JobMailMessageStatusEnum.IGNORED
        })
      );
      expect(summary.alerts).toBe(0);
    });

    it('creates the source of a new sender domain once, named by the domain', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      sources.findByURL.mockResolvedValue(undefined);
      sources.create.mockResolvedValue(SOURCE);

      await subjectUnderTest.read();

      expect(sources.create).toHaveBeenCalledWith({
        source_name: 'jobs.example.com',
        source_url: 'mailto:@jobs.example.com',
        source_fetch_mode: SourceFetchModeEnum.JOB_MAIL
      });
      expect(log).toHaveBeenCalledWith({ message: 'Job mail source created', source_id: 25, domain: 'jobs.example.com' });
    });

    it('finds the source a parallel run created first', async () => {
      sources.findByURL.mockResolvedValueOnce(undefined).mockResolvedValueOnce(SOURCE);
      sources.create.mockResolvedValue(undefined);

      await expect(subjectUnderTest.read()).resolves.toMatchObject({ alerts: 1 });
    });

    it('refuses an alert whose source is neither found nor created', async () => {
      sources.findByURL.mockResolvedValue(undefined);
      sources.create.mockResolvedValue(undefined);

      await expect(subjectUnderTest.read()).rejects.toThrow('JOB_MAIL_SOURCE_NOT_CREATED: mailto:@jobs.example.com');
      expect(jobMailbox.close).toHaveBeenCalledTimes(1);
    });

    it('never takes the sender as the company of the positions of an alert', async () => {
      jobMailbox.listHeaders.mockResolvedValue([headers(1, { senderName: null })]);

      await subjectUnderTest.read();

      expect(listing.classify).toHaveBeenCalledWith('mailto:@jobs.example.com', expect.any(Array), undefined, false);
    });

    it('reads the cards of the plain text of a LinkedIn alert, with their title and company as the alert writes them', async () => {
      jobMailbox.fetchMessage.mockImplementation(jobMail => Promise.resolve(withBody(jobMail, ALERT_HTML, LINKEDIN_TEXT)));
      listing.classify.mockResolvedValue({
        positions: [
          {
            ...BACKEND,
            url: 'https://www.linkedin.com/jobs/view/4100000001/',
            title: 'Senior Backend Engineer Example',
            company: 'Example'
          },
          { ...QA, url: 'https://www.linkedin.com/jobs/view/4100000002/', title: 'QA Engineer', company: 'Sample' }
        ],
        notPostings: []
      });

      await subjectUnderTest.read();

      expect(listing.classify).toHaveBeenCalledWith(
        'mailto:@jobs.example.com',
        [
          {
            url: 'https://www.linkedin.com/jobs/view/4100000001/',
            text: 'Senior Backend Engineer',
            context: 'Senior Backend Engineer · Example Systems - Israel · Haifa'
          },
          {
            url: 'https://www.linkedin.com/jobs/view/4100000002/',
            text: 'QA Engineer',
            context: 'QA Engineer · Sample Labs · Tel Aviv-Yafo (Hybrid)'
          }
        ],
        undefined,
        false
      );

      const [plan] = vacancies.applyScan.mock.calls[0] ?? [];

      expect(plan?.inserts.map(insert => [insert.vacancy_title, insert.vacancy_company, insert.vacancy_dedup_key])).toEqual([
        ['Senior Backend Engineer', 'Example Systems - Israel', 'example systems israel|senior backend engineer'],
        ['QA Engineer', 'Sample Labs', 'sample labs|qa engineer']
      ]);
    });

    it('reads the HTML body and warns when a card of the plain text is not in the format', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const broken = `${LINKEDIN_TEXT}\n---------------------------------------------------------\nOnly a title\nView job: https://www.linkedin.com/comm/jobs/view/4100000003/`;

      jobMailbox.fetchMessage.mockImplementation(jobMail => Promise.resolve(withBody(jobMail, ALERT_HTML, broken)));

      await subjectUnderTest.read();

      expect(listing.classify).toHaveBeenCalledWith(
        'mailto:@jobs.example.com',
        [
          expect.objectContaining({ url: 'https://jobs.example.com/job/7', text: 'Backend Developer' }),
          expect.objectContaining({ url: 'https://jobs.example.com/job/8', text: 'QA Engineer' })
        ],
        undefined,
        false
      );
      expect(warn).toHaveBeenCalledWith({
        message: 'Job alert text not in the card format, the HTML body is read',
        provider_id: '7:1',
        cards: 2,
        malformed: 1
      });
    });

    it('reads the HTML body of an alert whose plain text has no cards, without a warning', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      jobMailbox.fetchMessage.mockImplementation(jobMail =>
        Promise.resolve(withBody(jobMail, ALERT_HTML, 'Backend Developer: https://jobs.example.com/job/7'))
      );

      await subjectUnderTest.read();

      expect(listing.classify).toHaveBeenCalledWith(
        'mailto:@jobs.example.com',
        [
          expect.objectContaining({ url: 'https://jobs.example.com/job/7' }),
          expect.objectContaining({ url: 'https://jobs.example.com/job/8' })
        ],
        undefined,
        false
      );
      expect(warn).not.toHaveBeenCalled();
    });

    it('asks the LLM nothing for an alert without links', async () => {
      jobMailbox.fetchMessage.mockImplementation(jobMail => Promise.resolve(withBody(jobMail, null)));
      vacancies.applyScan.mockResolvedValue({ created: [], updated: [], closedIds: [] });

      await expect(subjectUnderTest.read()).resolves.toMatchObject({ alerts: 1, positions: 0, created: 0, queued: 0 });
      expect(listing.classify).not.toHaveBeenCalled();
    });

    it('records an alert that failed for good with its code and reads the next one', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      jobMailbox.listHeaders.mockResolvedValue([headers(1), headers(2)]);
      jobMailbox.fetchMessage.mockRejectedValueOnce(new Error('JOB_MAIL_MESSAGE_GONE: 7:1'));

      const summary = await subjectUnderTest.read();

      expect(jobMailMessages.save).toHaveBeenCalledWith(
        expect.objectContaining({
          job_mail_message_provider_id: '7:1',
          job_mail_message_status: JobMailMessageStatusEnum.FAILED,
          job_mail_message_error: 'JOB_MAIL_MESSAGE_GONE',
          source_id: 25
        })
      );
      expect(jobMailMessages.save).toHaveBeenCalledWith(
        expect.objectContaining({ job_mail_message_provider_id: '7:2', job_mail_message_status: JobMailMessageStatusEnum.PROCESSED })
      );
      expect(jobMailbox.archive).toHaveBeenCalledTimes(1);
      expect(jobMailbox.archive).toHaveBeenCalledWith(headers(2));
      expect(warn).toHaveBeenCalledWith({ message: 'Job alert failed', provider_id: '7:1', code: 'JOB_MAIL_MESSAGE_GONE' });
      expect(summary).toMatchObject({ alerts: 1, failed: 1 });
    });

    it('passes a transient failure on, keeps the alert unrecorded and closes the mailbox', async () => {
      const transient = new Error('LLM_TIMEOUT: 60000 ms');

      listing.classify.mockRejectedValue(transient);

      await expect(subjectUnderTest.read()).rejects.toBe(transient);
      expect(jobMailMessages.save).not.toHaveBeenCalled();
      expect(jobMailbox.archive).not.toHaveBeenCalled();
      expect(jobMailbox.close).toHaveBeenCalledTimes(1);
    });

    it('passes on a mailbox that does not open', async () => {
      provider.open.mockRejectedValue(new Error('JOB_MAIL_AUTH_FAILED: refused'));

      await expect(subjectUnderTest.read()).rejects.toThrow('JOB_MAIL_AUTH_FAILED');
      expect(triage.classify).not.toHaveBeenCalled();
    });
  });

  describe('read — replay', () => {
    it('reads the window from the day given, all of it, and again every e-mail not handled — never a reply the owner decides', async () => {
      jobMailbox.listHeaders.mockResolvedValue([headers(1), headers(2), headers(3), headers(4), headers(5), headers(6)]);
      jobMailMessages.findKnown.mockResolvedValue(
        new Map([
          ['<mail-1@example.com>', { kind: JobMailKindEnum.JOB_ALERT, status: JobMailMessageStatusEnum.PROCESSED }],
          ['<mail-2@example.com>', { kind: JobMailKindEnum.RECRUITER, status: JobMailMessageStatusEnum.PROCESSED }],
          ['<mail-3@example.com>', { kind: JobMailKindEnum.RECRUITER, status: JobMailMessageStatusEnum.IGNORED }],
          ['<mail-5@example.com>', { kind: JobMailKindEnum.RECRUITER, status: JobMailMessageStatusEnum.UNMATCHED }],
          ['<mail-6@example.com>', { kind: JobMailKindEnum.RECRUITER, status: JobMailMessageStatusEnum.DISMISSED }]
        ])
      );
      triage.classify.mockResolvedValue([JobMailKindEnum.RECRUITER, JobMailKindEnum.OTHER]);

      const since = new Date('2026-11-12T00:00:00Z');
      const summary = await subjectUnderTest.read({ since, replay: true });

      expect(jobMailbox.listHeaders).toHaveBeenCalledWith(since, Number.MAX_SAFE_INTEGER);
      expect(triage.classify).toHaveBeenCalledWith([headers(3), headers(4)]);
      expect(replies.read).toHaveBeenCalledTimes(1);
      expect(replies.read).toHaveBeenCalledWith(expect.objectContaining({ headers: headers(3), replay: true }));
      expect(jobMailbox.archive.mock.calls.map(([jobMail]) => jobMail.providerId)).toEqual(['7:3', '7:1']);
      expect(events.mailReplayed).toHaveBeenCalledWith({ replies: 1, events: 1, unmatched: 0 });
      expect(decisions.retryUnmatched).toHaveBeenCalledWith(true);
      expect(summary).toMatchObject({ mails: 6, fresh: 2, replies: 1, archived: 2 });
    });

    it('sums the replies without an application for the summary message', async () => {
      jobMailbox.listHeaders.mockResolvedValue([headers(1), headers(2)]);
      triage.classify.mockResolvedValue([JobMailKindEnum.RECRUITER, JobMailKindEnum.RECRUITER]);
      replies.read
        .mockResolvedValueOnce({ processed: true, matched: false, status: null, archive: false })
        .mockResolvedValueOnce({ processed: true, matched: true, status: null, archive: true });

      await subjectUnderTest.read({ since: new Date('2026-11-12T00:00:00Z'), replay: true });

      expect(events.mailReplayed).toHaveBeenCalledWith({ replies: 2, events: 0, unmatched: 1 });
    });
  });

  describe('preview', () => {
    it('classifies every e-mail of the window, read before or not, shows the links of the alerts and stores nothing', async () => {
      jobMailbox.listHeaders.mockResolvedValue([headers(1), headers(2)]);
      triage.classify.mockResolvedValue([JobMailKindEnum.JOB_ALERT, JobMailKindEnum.OTHER]);

      const preview = await subjectUnderTest.preview({ hours: 48 });

      expect(provider.open).toHaveBeenCalledWith(false);
      expect(jobMailbox.listHeaders).toHaveBeenCalledWith(new Date('2026-11-22T12:00:00Z'), 100);
      expect(jobMailMessages.findKnown).not.toHaveBeenCalled();
      expect(jobMailbox.fetchMessage).toHaveBeenCalledTimes(1);
      expect(preview.messages.map(message => [message.headers.providerId, message.kind, message.links.map(link => link.url)])).toEqual([
        ['7:1', JobMailKindEnum.JOB_ALERT, ['https://jobs.example.com/job/7', 'https://jobs.example.com/job/8']],
        ['7:2', JobMailKindEnum.OTHER, []]
      ]);
      expect(jobMailMessages.save).not.toHaveBeenCalled();
      expect(jobMailbox.archive).not.toHaveBeenCalled();
      expect(vacancies.applyScan).not.toHaveBeenCalled();
      expect(listing.classify).not.toHaveBeenCalled();
      expect(jobMailbox.close).toHaveBeenCalledTimes(1);
    });

    it('shows the cards of the plain text of a LinkedIn alert, as the reading would classify them', async () => {
      jobMailbox.fetchMessage.mockImplementation(jobMail => Promise.resolve(withBody(jobMail, ALERT_HTML, LINKEDIN_TEXT)));

      const preview = await subjectUnderTest.preview();

      expect(preview.messages[0]?.links).toEqual([
        {
          url: 'https://www.linkedin.com/jobs/view/4100000001/',
          text: 'Senior Backend Engineer',
          context: 'Senior Backend Engineer · Example Systems - Israel · Haifa'
        },
        {
          url: 'https://www.linkedin.com/jobs/view/4100000002/',
          text: 'QA Engineer',
          context: 'QA Engineer · Sample Labs · Tel Aviv-Yafo (Hybrid)'
        }
      ]);
      expect(listing.classify).not.toHaveBeenCalled();
    });

    it('reads an e-mail the LLM left out as a job alert', async () => {
      triage.classify.mockResolvedValue([]);

      const preview = await subjectUnderTest.preview();

      expect(preview.messages[0]?.kind).toBe('job_alert');
    });
    it('shows what a reply says and where it would be written, and lists the whole window of a replay', async () => {
      const reply = {
        reply: { company: 'Northwind', position: null, kind: 'received', eventDate: null, summary: 'Application received' },
        match: { application: null, fitting: [] },
        status: null
      } as unknown as Awaited<ReturnType<MailReplyOrchestrator['preview']>>;

      triage.classify.mockResolvedValue([JobMailKindEnum.RECRUITER]);
      replies.preview.mockResolvedValue(reply);

      const preview = await subjectUnderTest.preview({ since: new Date('2026-11-12T00:00:00Z'), replay: true });

      expect(jobMailbox.listHeaders).toHaveBeenCalledWith(new Date('2026-11-12T00:00:00Z'), Number.MAX_SAFE_INTEGER);
      expect(replies.preview).toHaveBeenCalledWith(jobMailbox, headers(1));
      expect(replies.read).not.toHaveBeenCalled();
      expect(preview.messages[0]?.reply).toBe(reply);
    });

    it('tells whether the done folder exists, and the paths like it when it does not', async () => {
      jobMailbox.listFolders.mockResolvedValue(['INBOX', 'Jobs/Done']);

      await expect(subjectUnderTest.preview()).resolves.toMatchObject({ doneFolder: { path: 'Jobs/Done', found: true, similar: [] } });

      jobMailbox.listFolders.mockResolvedValue(['INBOX', 'jobs/done', 'Archive/Done', 'Sent']);

      await expect(subjectUnderTest.preview()).resolves.toMatchObject({
        doneFolder: { path: 'Jobs/Done', found: false, similar: ['jobs/done', 'Archive/Done'] }
      });
    });
  });
});
