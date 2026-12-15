import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { applicationEvents, applications, truncateTables } from '@job-agent/db';
import {
  type ApplicationEventSourceEnum,
  type ApplicationStatusEnum,
  type DashboardBucketEnum,
  type SourceStatusEnum,
  VacancyActionKindEnum,
  VacancyMatchVerdictEnum,
  VacancyStageEnum
} from '@job-agent/shared';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import {
  PIPELINE_TABLES,
  insertAction,
  insertMatch,
  insertProfileWithResume,
  insertSource,
  insertVacancy
} from '../../../../test/vacancy-fixtures.js';
import { localDay } from '../../applications/helpers/local-day.helper.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { dashboardPeriod } from '../helpers/dashboard-period.helper.js';
import type { IDashboardRange } from '../interfaces/dashboard-period.interface.js';
import { DashboardRepository } from './dashboard.repository.js';

/**
 * One day — 24 hours
 *
 * @type {number}
 */
const DAY_MS = 86_400_000;

/**
 * The countries of the owner: none, Israel, Ukraine
 *
 * @type {readonly string[]}
 */
const COUNTRIES: readonly string[] = ['none', 'IL', 'UA'];

/**
 * A moment some days ago
 *
 * @param {number} days
 *
 * @returns {Date}
 */
function daysAgo(days: number): Date {
  return new Date(Date.now() - days * DAY_MS);
}

describe('DashboardRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: DashboardRepository;
  let database: DatabaseService;
  let sourceId: number;
  let week: IDashboardRange;
  let weekBefore: IDashboardRange;

  /**
   * A vacancy of the source first seen some days ago, in Israel unless told otherwise
   *
   * @param {number} days
   * @param {Record<string, unknown>} [values]
   *
   * @returns {Promise<number>}
   */
  async function vacancySeen(days: number, values: Record<string, unknown> = {}): Promise<number> {
    const row = await insertVacancy(database, sourceId, {
      vacancy_country: 'IL',
      vacancy_stage: VacancyStageEnum.EXTRACTED,
      vacancy_first_seen_at: daysAgo(days),
      ...values
    });

    return row.vacancy_id;
  }

  /**
   * An application of a vacancy sent some days ago in its current status
   *
   * @param {number} vacancyId
   * @param {number} days
   * @param {string} status
   *
   * @returns {Promise<number>}
   */
  async function applicationOf(vacancyId: number, days: number, status = 'applied'): Promise<number> {
    const [row] = await database.db
      .insert(applications)
      .values({
        vacancy_id: vacancyId,
        application_status: status as ApplicationStatusEnum,
        application_applied_at: daysAgo(days),
        application_status_at: localDay(daysAgo(days))
      })
      .returning();

    return row?.application_id ?? 0;
  }

  /**
   * An event of an application some days ago, read from a reply unless told otherwise
   *
   * @param {number} applicationId
   * @param {string} status
   * @param {number} days
   * @param {string} [source]
   *
   * @returns {Promise<void>}
   */
  async function eventOf(applicationId: number, status: string, days: number, source = 'mail'): Promise<void> {
    await database.db.insert(applicationEvents).values({
      application_id: applicationId,
      application_event_status: status as ApplicationStatusEnum,
      application_event_at: localDay(daysAgo(days)),
      application_event_source: source as ApplicationEventSourceEnum
    });
  }

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [DashboardRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(DashboardRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, [...PIPELINE_TABLES]);
    sourceId = (await insertSource(database)).source_id;

    const period = dashboardPeriod(7, new Date());

    week = period.current;
    weekBefore = period.previous;
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  describe('vacancyCounts', () => {
    it('counts the vacancies of the period in the countries, closed ones included, and the fitting ones of them', async () => {
      const { resumeId } = await insertProfileWithResume(database, 'developer');
      const fit = await vacancySeen(1);
      const almost = await vacancySeen(2, { vacancy_country: null, vacancy_stage: VacancyStageEnum.CLOSED });

      await insertMatch(database, fit, resumeId);
      await insertMatch(database, almost, resumeId, { vacancy_match_verdict: VacancyMatchVerdictEnum.ALMOST });
      await vacancySeen(3, { vacancy_stage: VacancyStageEnum.SKIPPED, vacancy_skip_reason: 'level' });
      await vacancySeen(1, { vacancy_country: 'DE' });
      await vacancySeen(9);

      await expect(repository.vacancyCounts(week, COUNTRIES)).resolves.toEqual({ found: 3, matched: 2 });
      await expect(repository.vacancyCounts(weekBefore, COUNTRIES)).resolves.toEqual({ found: 1, matched: 0 });
      await expect(repository.vacancyCounts(week, [])).resolves.toEqual({ found: 4, matched: 2 });
    });

    it('takes no verdict of an old resume as a match', async () => {
      const { resumeId } = await insertProfileWithResume(database, 'developer', { isCurrent: false });

      await insertMatch(database, await vacancySeen(1), resumeId);

      await expect(repository.vacancyCounts(week, COUNTRIES)).resolves.toEqual({ found: 1, matched: 0 });
    });
  });

  describe('applicationCounts', () => {
    it('counts the sent ones and the first real answers of the period — no receipt, no closing of a vacancy', async () => {
      const refused = await applicationOf(await vacancySeen(5), 5, 'rejected');
      const received = await applicationOf(await vacancySeen(4), 4, 'responded');
      const closed = await applicationOf(await vacancySeen(4), 4, 'rejected');
      const answeredBefore = await applicationOf(await vacancySeen(20), 20, 'interview');

      await applicationOf(await vacancySeen(10), 10);
      await eventOf(refused, 'responded', 4);
      await eventOf(refused, 'rejected', 2);
      await eventOf(refused, 'rejected', 1, 'web');
      await eventOf(received, 'responded', 3);
      await eventOf(closed, 'rejected', 2, 'vacancy_closed');
      await eventOf(answeredBefore, 'rejected', 12);
      await eventOf(answeredBefore, 'interview', 2);

      await expect(repository.applicationCounts(week)).resolves.toEqual({ sent: 3, answered: 1, rejected: 1, interviews: 1, offers: 0 });
      await expect(repository.applicationCounts(weekBefore)).resolves.toEqual({
        sent: 1,
        answered: 1,
        rejected: 1,
        interviews: 0,
        offers: 0
      });
    });
  });

  describe('applicationStatuses', () => {
    it('sets apart the applications with no real answer sent before the silent time, and counts the answered ones', async () => {
      const refused = await applicationOf(await vacancySeen(20), 20, 'rejected');

      await eventOf(refused, 'rejected', 18);
      await applicationOf(await vacancySeen(20), 20);
      await applicationOf(await vacancySeen(16), 16, 'responded');
      await applicationOf(await vacancySeen(3), 3);

      const rows = await repository.applicationStatuses(daysAgo(14));

      expect(rows.map(row => ({ ...row, status: row.status })).sort((left, right) => left.status.localeCompare(right.status))).toEqual([
        { status: 'applied', count: 1, silent: 1, answered: 0 },
        { status: 'rejected', count: 1, silent: 0, answered: 1 },
        { status: 'responded', count: 0, silent: 1, answered: 0 }
      ]);
    });
  });

  describe('funnel', () => {
    it('groups the vacancies of the period in the countries by their way', async () => {
      const { resumeId } = await insertProfileWithResume(database, 'developer');
      const skipped = await vacancySeen(1);
      const missed = await vacancySeen(1, { vacancy_stage: VacancyStageEnum.CLOSED });
      const screened = await vacancySeen(1, { vacancy_stage: VacancyStageEnum.CLOSED, vacancy_skip_reason: 'role' });
      const interviewed = await applicationOf(screened, 1, 'interview');

      await insertMatch(database, skipped, resumeId);
      await insertMatch(database, missed, resumeId);
      await insertAction(database, skipped, VacancyActionKindEnum.INTERESTED);
      await insertAction(database, skipped, VacancyActionKindEnum.SKIPPED);
      await eventOf(interviewed, 'responded', 1);
      await eventOf(interviewed, 'interview', 0);
      await vacancySeen(1, { vacancy_country: 'DE' });

      const rows = await repository.funnel(week, COUNTRIES);

      expect(rows).toHaveLength(3);
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ screened: false, closed: false, matched: true, lastAction: 'skipped', status: null, count: 1 }),
          expect.objectContaining({ screened: false, closed: true, matched: true, lastAction: null, status: null, count: 1 }),
          expect.objectContaining({
            screened: true,
            closed: true,
            hasVerdict: false,
            status: 'interview',
            answered: true,
            autoReplied: true,
            interview: true,
            offer: false,
            rejected: false,
            count: 1
          })
        ])
      );
    });
  });

  describe('activity', () => {
    it('counts each kind by the local day, answers by the day of their event, only the real ones', async () => {
      const vacancyId = await vacancySeen(2);
      const applicationId = await applicationOf(vacancyId, 2);

      await vacancySeen(2, { vacancy_country: 'DE' });
      await eventOf(applicationId, 'responded', 1);
      await eventOf(applicationId, 'rejected', 1);

      const activity = await repository.activity(
        week,
        'day' as DashboardBucketEnum,
        Intl.DateTimeFormat().resolvedOptions().timeZone,
        COUNTRIES
      );

      expect(activity).toEqual({
        vacancies: [{ at: localDay(daysAgo(2)), count: 1 }],
        applications: [{ at: localDay(daysAgo(2)), count: 1 }],
        answers: [{ at: localDay(daysAgo(1)), count: 1 }]
      });
    });
  });

  describe('stoppedSources', () => {
    it('counts the switched-on sources the crawler stopped', async () => {
      await insertSource(database, { source_status: 'blocked' as SourceStatusEnum });
      await insertSource(database, { source_status: 'blocked_by_robots' as SourceStatusEnum });
      await insertSource(database, { source_status: 'blocked' as SourceStatusEnum, source_is_active: false });

      await expect(repository.stoppedSources()).resolves.toBe(2);
    });
  });
});
