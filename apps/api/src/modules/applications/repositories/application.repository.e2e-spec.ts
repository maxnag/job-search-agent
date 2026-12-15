import { Test, type TestingModule } from '@nestjs/testing';
import { eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  applicationEvents,
  applications,
  jobMailMessages,
  profiles,
  resumes,
  truncateTables,
  vacancies,
  viewedRecords
} from '@job-agent/db';
import {
  ApplicationChannelEnum,
  ApplicationEventSourceEnum,
  ApplicationSortEnum,
  ApplicationStatusEnum,
  JobMailKindEnum,
  JobMailMessageStatusEnum,
  JobMailProviderEnum,
  SortOrderEnum,
  VacancyMatchVerdictEnum,
  VacancyStageEnum,
  ViewedKindEnum
} from '@job-agent/shared';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import {
  PIPELINE_TABLES,
  insertMatch,
  insertProfileWithResume,
  insertResume,
  insertSource,
  insertVacancy
} from '../../../../test/vacancy-fixtures.js';
import { DatabaseService } from '../../database/services/database.service.js';
import type { IApplicationFilter } from '../interfaces/application-filter.interface.js';
import { ApplicationRepository } from './application.repository.js';

const PAGE = { page: 1, pageSize: 25, sort: ApplicationSortEnum.STATUS_AT, order: SortOrderEnum.DESC };

describe('ApplicationRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: ApplicationRepository;
  let database: DatabaseService;
  let sourceId: number;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [ApplicationRepository, testDatabaseProvider()] }).compile();

    repository = moduleFixture.get(ApplicationRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, [viewedRecords, ...PIPELINE_TABLES]);

    sourceId = (await insertSource(database)).source_id;
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  /**
   * A vacancy with its application opened on the given day
   *
   * @param {Parameters<typeof insertVacancy>[2]} [values]
   * @param {ApplicationChannelEnum | null} [channel]
   * @param {string} [today]
   *
   * @returns {Promise<{ vacancyId: number, applicationId: number }>}
   */
  async function applied(
    values: Parameters<typeof insertVacancy>[2] = {},
    channel: ApplicationChannelEnum | null = null,
    today = '2026-11-20'
  ): Promise<{ vacancyId: number; applicationId: number }> {
    const vacancyId = (await insertVacancy(database, sourceId, values)).vacancy_id;
    const { applicationId } = await repository.create({ vacancyId, resumeId: null, channel, today });

    return { vacancyId, applicationId };
  }

  /**
   * Vacancy ids of a page of the list
   *
   * @param {IApplicationFilter} filter
   * @param {Partial<typeof PAGE>} [request]
   *
   * @returns {Promise<number[]>}
   */
  async function listed(filter: IApplicationFilter, request: Partial<typeof PAGE> = {}): Promise<number[]> {
    const page = await repository.findPage(filter, { ...PAGE, ...request });

    return page.applications.map(row => row.vacancyId);
  }

  it('sorts the list by id and tells the opened application', async () => {
    const first = await applied();
    const second = await applied({ vacancy_title: 'Frontend Developer' });

    await database.db
      .insert(viewedRecords)
      .values({ viewed_record_kind: ViewedKindEnum.APPLICATION, viewed_record_key: String(first.applicationId) });

    await expect(listed({}, { sort: ApplicationSortEnum.ID, order: SortOrderEnum.ASC })).resolves.toEqual([
      first.vacancyId,
      second.vacancyId
    ]);
    await expect(listed({}, { sort: ApplicationSortEnum.ID, order: SortOrderEnum.DESC })).resolves.toEqual([
      second.vacancyId,
      first.vacancyId
    ]);
    await expect(repository.findOne(first.applicationId)).resolves.toMatchObject({ isViewed: true });
    await expect(repository.findOne(second.applicationId)).resolves.toMatchObject({ isViewed: false });
  });

  it('sorts by the id of the vacancy, not by the order the applications were opened', async () => {
    const older = (await insertVacancy(database, sourceId)).vacancy_id;
    const newer = (await insertVacancy(database, sourceId, { vacancy_title: 'Frontend Developer' })).vacancy_id;

    await repository.create({ vacancyId: newer, resumeId: null, channel: null, today: '2026-11-20' });
    await repository.create({ vacancyId: older, resumeId: null, channel: null, today: '2026-11-21' });

    await expect(listed({}, { sort: ApplicationSortEnum.ID, order: SortOrderEnum.ASC })).resolves.toEqual([older, newer]);
  });

  describe('create', () => {
    it('opens the application with its first applied event of the day', async () => {
      const vacancyId = (await insertVacancy(database, sourceId)).vacancy_id;
      const { resumeId } = await insertProfileWithResume(database, 'developer');

      const opened = await repository.create({ vacancyId, resumeId, channel: ApplicationChannelEnum.LINKEDIN, today: '2026-11-20' });

      expect(opened.created).toBe(true);
      await expect(repository.findOne(opened.applicationId)).resolves.toMatchObject({
        vacancyId,
        resumeId,
        status: ApplicationStatusEnum.APPLIED,
        channel: ApplicationChannelEnum.LINKEDIN,
        statusAt: '2026-11-20'
      });
      await expect(repository.findEvents(opened.applicationId)).resolves.toMatchObject([
        { status: ApplicationStatusEnum.APPLIED, at: '2026-11-20', note: null }
      ]);
    });

    it('opens the application at the moment given — the day a reply about it came', async () => {
      const vacancyId = (await insertVacancy(database, sourceId)).vacancy_id;
      const appliedAt = new Date('2026-11-18T12:00:00Z');

      const opened = await repository.create({ vacancyId, resumeId: null, channel: null, appliedAt, today: '2026-11-18' });

      await expect(repository.findOne(opened.applicationId)).resolves.toMatchObject({ appliedAt, statusAt: '2026-11-18' });
    });

    it('opens one application per vacancy: a second applied answers the first, unchanged, without an event', async () => {
      const { vacancyId, applicationId } = await applied({}, ApplicationChannelEnum.FORM);

      await expect(
        repository.create({ vacancyId, resumeId: null, channel: ApplicationChannelEnum.EMAIL, today: '2026-11-25' })
      ).resolves.toEqual({
        applicationId,
        created: false
      });
      await expect(repository.findOne(applicationId)).resolves.toMatchObject({
        channel: ApplicationChannelEnum.FORM,
        statusAt: '2026-11-20'
      });
      await expect(repository.findEvents(applicationId)).resolves.toHaveLength(1);
    });

    it('opens both of two applied pressed at once — one application, no error', async () => {
      const vacancyId = (await insertVacancy(database, sourceId)).vacancy_id;
      const request = { vacancyId, resumeId: null, channel: null, today: '2026-11-20' };

      const [first, second] = await Promise.all([repository.create(request), repository.create(request)]);

      expect(first.applicationId).toBe(second.applicationId);
      expect([first.created, second.created].filter(Boolean)).toHaveLength(1);
      await expect(database.db.select().from(applications)).resolves.toHaveLength(1);
    });
  });

  describe('findByVacancy', () => {
    it('finds the application of the vacancy, none for a vacancy without one', async () => {
      const { vacancyId, applicationId } = await applied();
      const other = (await insertVacancy(database, sourceId)).vacancy_id;

      await expect(repository.findByVacancy(vacancyId)).resolves.toMatchObject({ applicationId });
      await expect(repository.findByVacancy(other)).resolves.toBeUndefined();
    });
  });

  describe('findTarget', () => {
    it('reads the title, the company and the country of a vacancy; none for a vacancy that does not exist', async () => {
      const vacancyId = (await insertVacancy(database, sourceId, { vacancy_country: 'IL' })).vacancy_id;

      await expect(repository.findTarget(vacancyId)).resolves.toEqual({
        title: 'Backend Developer',
        company: 'Northwind',
        country: 'IL'
      });
      await expect(repository.findTarget(vacancyId + 1000)).resolves.toBeUndefined();
    });
  });

  describe('findInCountry', () => {
    it('reads the applications of the country but the vacancy asked about, the latest sent first, with their pages', async () => {
      const own = await applied({ vacancy_country: 'IL' });
      const older = await applied({ vacancy_country: 'IL', vacancy_company: 'Northwind.io' });
      const newer = await applied({ vacancy_country: 'IL', vacancy_title: 'Frontend Developer' });

      await applied({ vacancy_country: 'UA' });
      await applied({ vacancy_country: null });
      await insertVacancy(database, sourceId, { vacancy_country: 'IL' });

      const rows = await repository.findInCountry('IL', own.vacancyId);

      expect(rows.map(row => row.vacancyId)).toEqual([newer.vacancyId, older.vacancyId]);
      expect(rows[1]).toMatchObject({
        applicationId: older.applicationId,
        title: 'Backend Developer',
        company: 'Northwind.io',
        url: expect.stringMatching(/^https:\/\/careers\.example\.com\/jobs\//) as unknown,
        status: 'applied'
      });
      expect(rows[1]?.appliedAt).toBeInstanceOf(Date);
    });
  });

  describe('createEvent', () => {
    it('writes a status of the owner as from the web, unless told otherwise', async () => {
      const { applicationId } = await applied();

      await repository.createEvent({ applicationId, status: ApplicationStatusEnum.RESPONDED, at: '2026-11-21', note: null });

      expect((await repository.findEvents(applicationId)).map(event => event.source as string)).toEqual(['web', 'web']);
    });

    it('writes one event at most per e-mail, with its source, and leaves the status of a second write alone', async () => {
      const { applicationId } = await applied();
      const [mail] = await database.db
        .insert(jobMailMessages)
        .values({
          job_mail_message_key: '<reply-1@example.com>',
          job_mail_message_provider: JobMailProviderEnum.IMAP,
          job_mail_message_provider_id: '7:1',
          job_mail_message_sender_domain: 'careers.example.com',
          job_mail_message_received_at: new Date('2026-11-22T09:00:00Z'),
          job_mail_message_kind: JobMailKindEnum.RECRUITER,
          job_mail_message_status: JobMailMessageStatusEnum.PROCESSED,
          application_id: applicationId
        })
        .returning();
      const jobMailMessageId = mail?.job_mail_message_id ?? 0;
      const event = {
        applicationId,
        status: ApplicationStatusEnum.RESPONDED,
        at: '2026-11-22',
        note: 'Application received',
        source: ApplicationEventSourceEnum.MAIL,
        jobMailMessageId
      };

      await expect(repository.createEvent(event)).resolves.toBe(true);
      await expect(repository.createEvent({ ...event, status: ApplicationStatusEnum.OFFER, at: '2026-11-23' })).resolves.toBe(true);

      expect(await repository.findEvents(applicationId)).toEqual([
        expect.objectContaining({ status: 'applied', source: 'web' }),
        expect.objectContaining({ status: 'responded', at: '2026-11-22', note: 'Application received', source: 'mail' })
      ]);
      await expect(repository.findOne(applicationId)).resolves.toMatchObject({ status: 'responded', statusAt: '2026-11-22' });
    });

    it('takes the mark opened off the application with an event that is news, once the event is written', async () => {
      const { applicationId } = await applied();
      const mark = { viewed_record_kind: ViewedKindEnum.APPLICATION, viewed_record_key: String(applicationId) };
      const event = { applicationId, status: ApplicationStatusEnum.INTERVIEW, at: '2026-11-22', note: null };

      await database.db.insert(viewedRecords).values(mark);
      await repository.createEvent(event);
      await expect(repository.findOne(applicationId)).resolves.toMatchObject({ isViewed: true });

      await repository.createEvent({ ...event, unview: true });
      await expect(repository.findOne(applicationId)).resolves.toMatchObject({ isViewed: false });
    });

    it('leaves the mark opened alone when the event of the same e-mail is not written again', async () => {
      const { applicationId } = await applied();
      const [mail] = await database.db
        .insert(jobMailMessages)
        .values({
          job_mail_message_key: '<reply-3@example.com>',
          job_mail_message_provider: JobMailProviderEnum.IMAP,
          job_mail_message_provider_id: '7:3',
          job_mail_message_sender_domain: 'careers.example.com',
          job_mail_message_received_at: new Date('2026-11-22T09:00:00Z'),
          job_mail_message_kind: JobMailKindEnum.RECRUITER,
          job_mail_message_status: JobMailMessageStatusEnum.PROCESSED,
          application_id: applicationId
        })
        .returning();
      const event = {
        applicationId,
        status: ApplicationStatusEnum.INTERVIEW,
        at: '2026-11-22',
        note: null,
        source: ApplicationEventSourceEnum.MAIL,
        jobMailMessageId: mail?.job_mail_message_id ?? 0,
        unview: true
      };

      await repository.createEvent(event);
      await database.db
        .insert(viewedRecords)
        .values({ viewed_record_kind: ViewedKindEnum.APPLICATION, viewed_record_key: String(applicationId) });
      await repository.createEvent(event);

      await expect(repository.findOne(applicationId)).resolves.toMatchObject({ isViewed: true });
    });

    it('keeps the event when its e-mail row is deleted', async () => {
      const { applicationId } = await applied();
      const [mail] = await database.db
        .insert(jobMailMessages)
        .values({
          job_mail_message_key: '<reply-2@example.com>',
          job_mail_message_provider: JobMailProviderEnum.IMAP,
          job_mail_message_provider_id: '7:2',
          job_mail_message_sender_domain: 'careers.example.com',
          job_mail_message_received_at: new Date('2026-11-22T09:00:00Z'),
          job_mail_message_kind: JobMailKindEnum.RECRUITER,
          job_mail_message_status: JobMailMessageStatusEnum.PROCESSED
        })
        .returning();

      await repository.createEvent({
        applicationId,
        status: ApplicationStatusEnum.REJECTED,
        at: '2026-11-22',
        note: null,
        source: ApplicationEventSourceEnum.MAIL,
        jobMailMessageId: mail?.job_mail_message_id
      });
      await database.db.delete(jobMailMessages);

      const [stored] = await database.db
        .select({ jobMailMessageId: applicationEvents.job_mail_message_id, source: applicationEvents.application_event_source })
        .from(applicationEvents)
        .where(eq(applicationEvents.application_event_status, ApplicationStatusEnum.REJECTED));

      expect(stored).toEqual({ jobMailMessageId: null, source: 'mail' });
    });

    it('makes the latest status by day the current one', async () => {
      const { applicationId } = await applied();

      await expect(
        repository.createEvent({
          applicationId,
          status: ApplicationStatusEnum.INTERVIEW,
          at: '2026-11-25',
          note: 'call with the team lead'
        })
      ).resolves.toBe(true);

      await expect(repository.findOne(applicationId)).resolves.toMatchObject({
        status: ApplicationStatusEnum.INTERVIEW,
        statusAt: '2026-11-25'
      });
    });

    it('keeps the current status when a status of an earlier day is added, the history in the order of the days', async () => {
      const { applicationId } = await applied();

      await repository.createEvent({ applicationId, status: ApplicationStatusEnum.INTERVIEW, at: '2026-11-25', note: null });
      await repository.createEvent({ applicationId, status: ApplicationStatusEnum.RESPONDED, at: '2026-11-22', note: null });

      await expect(repository.findOne(applicationId)).resolves.toMatchObject({
        status: ApplicationStatusEnum.INTERVIEW,
        statusAt: '2026-11-25'
      });
      expect((await repository.findEvents(applicationId)).map(event => event.status)).toEqual([
        ApplicationStatusEnum.APPLIED,
        ApplicationStatusEnum.RESPONDED,
        ApplicationStatusEnum.INTERVIEW
      ]);
    });

    it('makes the later of two statuses of one day the current one', async () => {
      const { applicationId } = await applied();

      await repository.createEvent({ applicationId, status: ApplicationStatusEnum.INTERVIEW, at: '2026-11-25', note: null });
      await repository.createEvent({ applicationId, status: ApplicationStatusEnum.REJECTED, at: '2026-11-25', note: null });

      await expect(repository.findOne(applicationId)).resolves.toMatchObject({ status: ApplicationStatusEnum.REJECTED });
    });

    it('makes a status set on the day of applied the current one', async () => {
      const { applicationId } = await applied();

      await repository.createEvent({ applicationId, status: ApplicationStatusEnum.WITHDRAWN, at: '2026-11-20', note: null });

      await expect(repository.findOne(applicationId)).resolves.toMatchObject({ status: ApplicationStatusEnum.WITHDRAWN });
    });

    it('stores nothing for an application that does not exist', async () => {
      await expect(
        repository.createEvent({ applicationId: 999_999, status: ApplicationStatusEnum.OFFER, at: '2026-11-25', note: null })
      ).resolves.toBe(false);
      await expect(database.db.select().from(applicationEvents)).resolves.toEqual([]);
    });
  });

  describe('deleteMailEvent', () => {
    /**
     * A reply e-mail row
     *
     * @param {string} key
     *
     * @returns {Promise<number>}
     */
    async function mailRow(key: string): Promise<number> {
      const [mail] = await database.db
        .insert(jobMailMessages)
        .values({
          job_mail_message_key: key,
          job_mail_message_provider: JobMailProviderEnum.IMAP,
          job_mail_message_provider_id: '7:3',
          job_mail_message_sender_domain: 'careers.example.com',
          job_mail_message_received_at: new Date('2026-11-22T09:00:00Z'),
          job_mail_message_kind: JobMailKindEnum.RECRUITER,
          job_mail_message_status: JobMailMessageStatusEnum.PROCESSED
        })
        .returning();

      return mail?.job_mail_message_id ?? 0;
    }

    it('deletes the status of the e-mail and gives the application the latest status left', async () => {
      const { applicationId } = await applied();
      const mail = await mailRow('<reply-3@example.com>');

      await repository.createEvent({ applicationId, status: ApplicationStatusEnum.RESPONDED, at: '2026-11-21', note: null });
      await repository.createEvent({
        applicationId,
        status: ApplicationStatusEnum.REJECTED,
        at: '2026-11-22',
        note: 'They went on with others',
        source: ApplicationEventSourceEnum.MAIL,
        jobMailMessageId: mail
      });

      await expect(repository.deleteMailEvent(mail)).resolves.toBe(applicationId);
      await expect(repository.findOne(applicationId)).resolves.toMatchObject({ status: 'responded', statusAt: '2026-11-21' });
      await expect(repository.findEvents(applicationId)).resolves.toEqual([
        expect.objectContaining({ status: 'applied', jobMailMessageId: null }),
        expect.objectContaining({ status: 'responded', jobMailMessageId: null })
      ]);
    });

    it('answers nothing and changes nothing for an e-mail that wrote no status', async () => {
      const { applicationId } = await applied();
      const mail = await mailRow('<reply-4@example.com>');

      await expect(repository.deleteMailEvent(mail)).resolves.toBeUndefined();
      await expect(repository.findEvents(applicationId)).resolves.toHaveLength(1);
    });
  });

  describe('updateChannel', () => {
    it('changes the channel; nothing for an application that does not exist', async () => {
      const { applicationId } = await applied();

      await expect(repository.updateChannel(applicationId, ApplicationChannelEnum.EMAIL)).resolves.toBe(true);
      await expect(repository.findOne(applicationId)).resolves.toMatchObject({ channel: ApplicationChannelEnum.EMAIL });
      await expect(repository.updateChannel(999_999, ApplicationChannelEnum.EMAIL)).resolves.toBe(false);
    });
  });

  describe('findPage', () => {
    it('finds by a part of the company or of the title, ignoring case, the wildcards taken literally', async () => {
      const north = await applied({ vacancy_company: 'Northwind' });
      const title = await applied({ vacancy_company: 'Contoso', vacancy_title: 'Senior NORTH Engineer' });

      await applied({ vacancy_company: 'Fabrikam' });
      await applied({ vacancy_company: '100% Remote' });

      expect((await listed({ query: 'north' })).sort((left, right) => left - right)).toEqual(
        [north.vacancyId, title.vacancyId].sort((left, right) => left - right)
      );
      await expect(listed({ query: '_' })).resolves.toEqual([]);
      await expect(listed({ query: '0%' })).resolves.toHaveLength(1);
    });

    it('finds by the id of the vacancy too', async () => {
      const wanted = await applied({ vacancy_company: 'Northwind' });

      await applied({ vacancy_company: 'Fabrikam' });

      await expect(listed({ query: String(wanted.vacancyId) })).resolves.toEqual([wanted.vacancyId]);
      await expect(listed({ query: '2147483648' })).resolves.toEqual([]);
    });

    it('leaves out the opened applications when they are not wanted, takes both otherwise', async () => {
      const opened = await applied();
      const fresh = await applied({ vacancy_title: 'Frontend Developer' });

      await database.db
        .insert(viewedRecords)
        .values({ viewed_record_kind: ViewedKindEnum.APPLICATION, viewed_record_key: String(opened.applicationId) });

      await expect(listed({ viewed: false })).resolves.toEqual([fresh.vacancyId]);
      expect(await repository.findPage({ viewed: false }, PAGE)).toMatchObject({ total: 1 });
      expect((await listed({})).sort((left, right) => left - right)).toEqual(
        [opened.vacancyId, fresh.vacancyId].sort((left, right) => left - right)
      );
    });

    it('filters by the status, the country (any case) and the period of applied', async () => {
      const interview = await applied({ vacancy_country: 'IL' });
      const old = await applied({ vacancy_country: 'UA' });
      const nowhere = await applied({ vacancy_country: null });

      await repository.createEvent({
        applicationId: interview.applicationId,
        status: ApplicationStatusEnum.INTERVIEW,
        at: '2026-11-25',
        note: null
      });
      await database.db
        .update(applications)
        .set({ application_applied_at: sql`now() - interval '40 days'` })
        .where(inArray(applications.application_id, [old.applicationId, nowhere.applicationId]));

      await expect(listed({ statuses: [ApplicationStatusEnum.INTERVIEW] })).resolves.toEqual([interview.vacancyId]);
      await expect(listed({ countries: ['ua'] })).resolves.toEqual([old.vacancyId]);
      await expect(listed({ countries: ['none'] })).resolves.toEqual([nowhere.vacancyId]);
      await expect(listed({ sinceDays: 30 })).resolves.toEqual([interview.vacancyId]);
    });

    it('filters by the channel, «no channel» alone or with the channels', async () => {
      const form = await applied({}, ApplicationChannelEnum.FORM);
      const email = await applied({}, ApplicationChannelEnum.EMAIL);
      const untold = await applied({}, null);

      await expect(listed({ channels: [ApplicationChannelEnum.FORM] })).resolves.toEqual([form.vacancyId]);
      await expect(listed({ noChannel: true })).resolves.toEqual([untold.vacancyId]);
      expect((await listed({ channels: [ApplicationChannelEnum.EMAIL], noChannel: true })).sort((left, right) => left - right)).toEqual(
        [email.vacancyId, untold.vacancyId].sort((left, right) => left - right)
      );
      await expect(listed({})).resolves.toHaveLength(3);
    });

    it('sorts by the day of the status, of applied or by the company, and pages with the total of all', async () => {
      const first = await applied({ vacancy_company: 'beta' }, null, '2026-11-10');
      const second = await applied({ vacancy_company: 'Alpha' }, null, '2026-11-15');
      const third = await applied({ vacancy_company: 'gamma' }, null, '2026-11-20');

      await expect(listed({})).resolves.toEqual([third.vacancyId, second.vacancyId, first.vacancyId]);
      await expect(listed({}, { sort: ApplicationSortEnum.COMPANY, order: SortOrderEnum.ASC })).resolves.toEqual([
        second.vacancyId,
        first.vacancyId,
        third.vacancyId
      ]);
      await expect(listed({}, { sort: ApplicationSortEnum.APPLIED_AT, order: SortOrderEnum.ASC })).resolves.toEqual([
        first.vacancyId,
        second.vacancyId,
        third.vacancyId
      ]);

      const page = await repository.findPage({}, { ...PAGE, page: 2, pageSize: 2 });

      expect(page.total).toBe(3);
      expect(page.applications.map(row => row.vacancyId)).toEqual([first.vacancyId]);
    });

    it('answers an empty page with a total of zero', async () => {
      await expect(repository.findPage({}, PAGE)).resolves.toEqual({ total: 0, applications: [] });
    });
  });

  describe('resumes', () => {
    it('finds the current resumes that fit, fit before almost, a no_fit and an older version left out', async () => {
      const vacancyId = (await insertVacancy(database, sourceId, { vacancy_stage: VacancyStageEnum.EXTRACTED })).vacancy_id;
      const almost = await insertProfileWithResume(database, 'lead');
      const fit = await insertProfileWithResume(database, 'developer');
      const noFit = await insertProfileWithResume(database, 'cook');
      const older = await insertResume(database, fit.profileId, { isCurrent: false });

      await insertMatch(database, vacancyId, almost.resumeId, { vacancy_match_verdict: VacancyMatchVerdictEnum.ALMOST });
      await insertMatch(database, vacancyId, fit.resumeId, { vacancy_match_verdict: VacancyMatchVerdictEnum.FIT });
      await insertMatch(database, vacancyId, noFit.resumeId, { vacancy_match_verdict: VacancyMatchVerdictEnum.NO_FIT });
      await insertMatch(database, vacancyId, older, { vacancy_match_verdict: VacancyMatchVerdictEnum.FIT });

      await expect(repository.findFittingResumes(vacancyId)).resolves.toMatchObject([
        {
          profileId: fit.profileId,
          profile: 'developer',
          verdict: VacancyMatchVerdictEnum.FIT,
          resumeId: fit.resumeId,
          fileName: 'cv.pdf'
        },
        { profileId: almost.profileId, profile: 'lead', verdict: VacancyMatchVerdictEnum.ALMOST, resumeId: almost.resumeId }
      ]);
    });

    it('finds the current resume of a profile, none for a profile without one', async () => {
      const { profileId, resumeId } = await insertProfileWithResume(database, 'developer');
      const [empty] = await database.db.insert(profiles).values({ profile_name: 'cook', profile_preferences: {} }).returning();

      await insertResume(database, profileId, { isCurrent: false });

      await expect(repository.findCurrentResumeId(profileId)).resolves.toBe(resumeId);
      await expect(repository.findCurrentResumeId(empty?.profile_id ?? 0)).resolves.toBeUndefined();
    });

    it('finds the profile and the file of a resume version', async () => {
      const { resumeId } = await insertProfileWithResume(database, 'developer');

      await expect(repository.findResume(resumeId)).resolves.toEqual({ resumeId, profile: 'developer', fileName: 'cv.pdf' });
      await expect(repository.findResume(999_999)).resolves.toBeUndefined();
    });

    it('keeps the application when its resume version is deleted, the resume gone', async () => {
      const vacancyId = (await insertVacancy(database, sourceId)).vacancy_id;
      const { resumeId } = await insertProfileWithResume(database, 'developer');
      const { applicationId } = await repository.create({ vacancyId, resumeId, channel: null, today: '2026-11-20' });

      await database.db.delete(resumes).where(eq(resumes.resume_id, resumeId));

      await expect(repository.findOne(applicationId)).resolves.toMatchObject({ resumeId: null });
    });
  });

  describe('createVacancyClosedEvents', () => {
    /**
     * Close a vacancy the way the crawler does
     *
     * @param {number} vacancyId
     *
     * @returns {Promise<void>}
     */
    async function close(vacancyId: number): Promise<void> {
      await database.db
        .update(vacancies)
        .set({ vacancy_stage: VacancyStageEnum.CLOSED, vacancy_closed_at: sql`now()` })
        .where(eq(vacancies.vacancy_id, vacancyId));
    }

    /**
     * Events of the history of an application, by their order of writing
     *
     * @param {number} applicationId
     *
     * @returns {Promise<{ status: string; at: string; source: string }[]>}
     */
    async function history(applicationId: number): Promise<{ status: string; at: string; source: string }[]> {
      return database.db
        .select({
          status: applicationEvents.application_event_status,
          at: applicationEvents.application_event_at,
          source: applicationEvents.application_event_source
        })
        .from(applicationEvents)
        .where(eq(applicationEvents.application_id, applicationId))
        .orderBy(applicationEvents.application_event_id);
    }

    it('writes the closing once per application, with the status it has, of closed vacancies only', async () => {
      const closed = await applied();
      const open = await applied();
      const unapplied = (await insertVacancy(database, sourceId)).vacancy_id;

      await repository.createEvent({
        applicationId: closed.applicationId,
        status: ApplicationStatusEnum.INTERVIEW,
        at: '2026-11-25',
        note: null
      });
      await close(closed.vacancyId);
      await close(unapplied);

      const ids = [closed.vacancyId, open.vacancyId, unapplied];

      await expect(repository.createVacancyClosedEvents(ids, '2026-12-01')).resolves.toEqual([closed.applicationId]);
      await expect(repository.createVacancyClosedEvents(ids, '2026-12-02')).resolves.toEqual([]);
      await expect(repository.createVacancyClosedEvents([], '2026-12-02')).resolves.toEqual([]);

      expect((await history(closed.applicationId)).at(-1)).toEqual({ status: 'interview', at: '2026-12-01', source: 'vacancy_closed' });
      expect(await history(open.applicationId)).toHaveLength(1);
    });

    it('never makes the closing the status: a status written later for an earlier day still becomes it', async () => {
      const { vacancyId, applicationId } = await applied();

      await close(vacancyId);
      await repository.createVacancyClosedEvents([vacancyId], '2026-12-05');
      await repository.createEvent({ applicationId, status: ApplicationStatusEnum.REJECTED, at: '2026-12-01', note: null });

      const [row] = await database.db
        .select({ status: applications.application_status, at: applications.application_status_at })
        .from(applications)
        .where(eq(applications.application_id, applicationId));

      expect(row).toEqual({ status: 'rejected', at: '2026-12-01' });
    });
  });
});
