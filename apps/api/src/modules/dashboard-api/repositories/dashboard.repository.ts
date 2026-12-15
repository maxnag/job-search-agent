import { Injectable } from '@nestjs/common';
import { type AnyColumn, type SQL, and, asc, desc, eq, gte, inArray, lt, ne, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';

import { applicationEvents, applications, sources, vacancies, vacancyActions } from '@job-agent/db';
import {
  APPLICATION_ANSWER_STATUSES,
  ApplicationEventSourceEnum,
  ApplicationStatusEnum,
  DashboardBucketEnum,
  type IDashboardApplicationCounts,
  type IDashboardVacancyCounts,
  SourceStatusEnum,
  VacancyStageEnum
} from '@job-agent/shared';

import { DatabaseService } from '../../database/services/database.service.js';
import { bestVerdicts } from '../../report/helpers/best-verdicts.helper.js';
import { countryCondition } from '../../report/helpers/country-condition.helper.js';
import type { IDashboardRange } from '../interfaces/dashboard-period.interface.js';
import type {
  IDashboardActivityRows,
  IDashboardFunnelRow,
  IDashboardStatusRow,
  IDashboardStepCount
} from '../interfaces/dashboard-row.interface.js';

/**
 * The statuses of an application that reached an interview — an offer comes after one
 *
 * @type {readonly ApplicationStatusEnum[]}
 */
const INTERVIEW_STATUSES: readonly ApplicationStatusEnum[] = [ApplicationStatusEnum.INTERVIEW, ApplicationStatusEnum.OFFER];

/**
 * The current statuses of an application the company has not answered: sent, or only its receipt confirmed
 *
 * @type {readonly ApplicationStatusEnum[]}
 */
const UNANSWERED_STATUSES: readonly ApplicationStatusEnum[] = [ApplicationStatusEnum.APPLIED, ApplicationStatusEnum.RESPONDED];

/**
 * The format of the start of a step in Postgres, as `localHour` and `localDay` write it
 *
 * @type {Readonly<Record<DashboardBucketEnum, string>>}
 */
const STEP_FORMATS: Readonly<Record<DashboardBucketEnum, string>> = {
  [DashboardBucketEnum.HOUR]: 'YYYY-MM-DD"T"HH24:00',
  [DashboardBucketEnum.DAY]: 'YYYY-MM-DD'
};

/**
 * One table counted by the step of the activity
 */
interface IStepQuery {
  /**
   * Table
   *
   * @var {PgTable}
   */
  readonly table: PgTable;

  /**
   * The moment of a record: a timestamp with a time zone, or a local timestamp when no time zone is given
   *
   * @var {SQL}
   */
  readonly moment: SQL;

  /**
   * The records counted
   *
   * @var {SQL | undefined}
   */
  readonly where: SQL | undefined;

  /**
   * Step
   *
   * @var {DashboardBucketEnum}
   */
  readonly bucket: DashboardBucketEnum;

  /**
   * The time zone the steps are local to
   *
   * @var {string | undefined}
   */
  readonly timeZone?: string;
}

/**
 * Counts what the home page shows: applications, vacancies, the funnel, the activity, the stopped sources
 */
@Injectable()
export class DashboardRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * What happened to the applications in a span: sent, first answered, refused, interviewed, offered. An application
   * counts once in each, however many events of a kind it has
   *
   * @param {IDashboardRange} range
   *
   * @returns {Promise<IDashboardApplicationCounts>}
   */
  async applicationCounts(range: IDashboardRange): Promise<IDashboardApplicationCounts> {
    const { db } = this.databaseService;
    const inDays = and(
      gte(applicationEvents.application_event_at, range.fromDay),
      lt(applicationEvents.application_event_at, range.untilDay)
    );
    const firstAnswers = db
      .select({ firstAnswerAt: sql<string>`min(${applicationEvents.application_event_at})`.as('first_answer_at') })
      .from(applicationEvents)
      .where(this.answeredWith(APPLICATION_ANSWER_STATUSES))
      .groupBy(applicationEvents.application_id)
      .as('first_answers');
    const [[sent], [answered], [events]] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)`.mapWith(Number) })
        .from(applications)
        .where(this.within(applications.application_applied_at, range)),
      db
        .select({ count: sql<number>`count(*)`.mapWith(Number) })
        .from(firstAnswers)
        .where(and(gte(firstAnswers.firstAnswerAt, range.fromDay), lt(firstAnswers.firstAnswerAt, range.untilDay))),
      db
        .select({
          rejected: this.applicationsWith([ApplicationStatusEnum.REJECTED]),
          interviews: this.applicationsWith([ApplicationStatusEnum.INTERVIEW]),
          offers: this.applicationsWith([ApplicationStatusEnum.OFFER])
        })
        .from(applicationEvents)
        .where(inDays)
    ]);

    return {
      sent: sent?.count ?? 0,
      answered: answered?.count ?? 0,
      rejected: events?.rejected ?? 0,
      interviews: events?.interviews ?? 0,
      offers: events?.offers ?? 0
    };
  }

  /**
   * The vacancies first seen in a span in the countries, and of them the ones that fit or almost fit the current
   * resume of some profile
   *
   * @param {IDashboardRange} range
   * @param {readonly string[]} countries Country codes, `NO_COUNTRY` for none; empty — every country
   *
   * @returns {Promise<IDashboardVacancyCounts>}
   */
  async vacancyCounts(range: IDashboardRange, countries: readonly string[]): Promise<IDashboardVacancyCounts> {
    const { db } = this.databaseService;
    const best = bestVerdicts(db);
    const [row] = await db
      .select({
        found: sql<number>`count(*)`.mapWith(Number),
        matched: sql<number>`count(*) filter (where coalesce(${best.fit}, false) or coalesce(${best.almost}, false))`.mapWith(Number)
      })
      .from(vacancies)
      .leftJoin(best, eq(best.vacancyId, vacancies.vacancy_id))
      .where(and(this.within(vacancies.vacancy_first_seen_at, range), countryCondition(countries)));

    return { found: row?.found ?? 0, matched: row?.matched ?? 0 };
  }

  /**
   * Every application by its current status: the silent ones of `applied` and `responded` apart, and the answered
   * ones of each status
   *
   * @param {Date} silentBefore An application sent before it with no answer is silent
   *
   * @returns {Promise<IDashboardStatusRow[]>}
   */
  async applicationStatuses(silentBefore: Date): Promise<IDashboardStatusRow[]> {
    const { db } = this.databaseService;
    const silent = sql`${inArray(applications.application_status, [...UNANSWERED_STATUSES])} and ${applications.application_applied_at} < ${silentBefore}`;
    const answered = db
      .select({ one: sql`1` })
      .from(applicationEvents)
      .where(and(eq(applicationEvents.application_id, applications.application_id), this.answeredWith(APPLICATION_ANSWER_STATUSES)));

    return db
      .select({
        status: applications.application_status,
        count: sql<number>`count(*) filter (where not (${silent}))`.mapWith(Number),
        silent: sql<number>`count(*) filter (where ${silent})`.mapWith(Number),
        answered: sql<number>`count(*) filter (where exists (${answered}))`.mapWith(Number)
      })
      .from(applications)
      .groupBy(applications.application_status);
  }

  /**
   * The vacancies first seen in a span in the countries, grouped by their way: screened out by code or not, closed or not, verdict,
   * the owner's last choice, the current status of their application and the steps it ever reached
   *
   * @param {IDashboardRange} range
   * @param {readonly string[]} countries Country codes, `NO_COUNTRY` for none; empty — every country
   *
   * @returns {Promise<IDashboardFunnelRow[]>}
   */
  async funnel(range: IDashboardRange, countries: readonly string[]): Promise<IDashboardFunnelRow[]> {
    const { db } = this.databaseService;
    const best = bestVerdicts(db);
    const latestActions = db
      .selectDistinctOn([vacancyActions.vacancy_id], { vacancyId: vacancyActions.vacancy_id, kind: vacancyActions.vacancy_action_kind })
      .from(vacancyActions)
      .orderBy(asc(vacancyActions.vacancy_id), desc(vacancyActions.vacancy_action_id))
      .as('latest_actions');
    const reached = db
      .select({
        applicationId: applicationEvents.application_id,
        answered: this.everReached(APPLICATION_ANSWER_STATUSES).as('reached_answer'),
        autoReplied: this.everReached([ApplicationStatusEnum.RESPONDED]).as('reached_auto_reply'),
        interview: this.everReached(INTERVIEW_STATUSES).as('reached_interview'),
        offer: this.everReached([ApplicationStatusEnum.OFFER]).as('reached_offer'),
        rejected: this.everReached([ApplicationStatusEnum.REJECTED]).as('reached_rejection')
      })
      .from(applicationEvents)
      .groupBy(applicationEvents.application_id)
      .as('reached');

    return db
      .select({
        screened: sql<boolean>`${vacancies.vacancy_skip_reason} is not null`,
        closed: sql<boolean>`${vacancies.vacancy_stage} = ${VacancyStageEnum.CLOSED}`,
        hasVerdict: sql<boolean>`${best.vacancyId} is not null`,
        matched: sql<boolean>`coalesce(${best.fit}, false) or coalesce(${best.almost}, false)`,
        lastAction: latestActions.kind,
        status: applications.application_status,
        answered: sql<boolean>`coalesce(${reached.answered}, false)`,
        autoReplied: sql<boolean>`coalesce(${reached.autoReplied}, false)`,
        interview: sql<boolean>`coalesce(${reached.interview}, false)`,
        offer: sql<boolean>`coalesce(${reached.offer}, false)`,
        rejected: sql<boolean>`coalesce(${reached.rejected}, false)`,
        count: sql<number>`count(*)`.mapWith(Number)
      })
      .from(vacancies)
      .leftJoin(best, eq(best.vacancyId, vacancies.vacancy_id))
      .leftJoin(latestActions, eq(latestActions.vacancyId, vacancies.vacancy_id))
      .leftJoin(applications, eq(applications.vacancy_id, vacancies.vacancy_id))
      .leftJoin(reached, eq(reached.applicationId, applications.application_id))
      .where(and(this.within(vacancies.vacancy_first_seen_at, range), countryCondition(countries)))
      .groupBy(sql`1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11`);
  }

  /**
   * The activity of a span by step, only the steps that have something. The answers go by the day of their event; an
   * hour by hour activity puts them at the hour they were written, as their day carries no time
   *
   * @param {IDashboardRange} range
   * @param {DashboardBucketEnum} bucket
   * @param {string} timeZone The time zone the steps are local to
   * @param {readonly string[]} countries The countries of the vacancies; empty — every country
   *
   * @returns {Promise<IDashboardActivityRows>}
   */
  async activity(
    range: IDashboardRange,
    bucket: DashboardBucketEnum,
    timeZone: string,
    countries: readonly string[]
  ): Promise<IDashboardActivityRows> {
    const answerStatuses = this.answeredWith(APPLICATION_ANSWER_STATUSES);
    const answers: IStepQuery =
      bucket === DashboardBucketEnum.HOUR
        ? {
            table: applicationEvents,
            moment: sql`${applicationEvents.dt_create}`,
            where: and(answerStatuses, this.within(applicationEvents.dt_create, range)),
            bucket,
            timeZone
          }
        : {
            table: applicationEvents,
            moment: sql`${applicationEvents.application_event_at}::timestamp`,
            where: and(
              answerStatuses,
              gte(applicationEvents.application_event_at, range.fromDay),
              lt(applicationEvents.application_event_at, range.untilDay)
            ),
            bucket
          };
    const [vacancySteps, applicationSteps, answerSteps] = await Promise.all([
      this.countSteps({
        table: vacancies,
        moment: sql`${vacancies.vacancy_first_seen_at}`,
        where: and(this.within(vacancies.vacancy_first_seen_at, range), countryCondition(countries)),
        bucket,
        timeZone
      }),
      this.countSteps({
        table: applications,
        moment: sql`${applications.application_applied_at}`,
        where: this.within(applications.application_applied_at, range),
        bucket,
        timeZone
      }),
      this.countSteps(answers)
    ]);

    return { vacancies: vacancySteps, applications: applicationSteps, answers: answerSteps };
  }

  /**
   * The switched-on sources the crawler stopped
   *
   * @returns {Promise<number>}
   */
  async stoppedSources(): Promise<number> {
    const [row] = await this.databaseService.db
      .select({ count: sql<number>`count(*)`.mapWith(Number) })
      .from(sources)
      .where(and(eq(sources.source_is_active, true), ne(sources.source_status, SourceStatusEnum.OK)));

    return row?.count ?? 0;
  }

  /**
   * An event of one of the statuses that came from the company or the owner — not one the code wrote when the vacancy
   * closed
   *
   * @param {readonly ApplicationStatusEnum[]} statuses
   *
   * @returns {SQL}
   */
  private answeredWith(statuses: readonly ApplicationStatusEnum[]): SQL {
    return sql`${inArray(applicationEvents.application_event_status, [...statuses])} and ${ne(applicationEvents.application_event_source, ApplicationEventSourceEnum.VACANCY_CLOSED)}`;
  }

  /**
   * A moment inside a span
   *
   * @param {AnyColumn} column
   * @param {IDashboardRange} range
   *
   * @returns {SQL | undefined}
   */
  private within(column: AnyColumn, range: IDashboardRange): SQL | undefined {
    return and(gte(column, range.from), lt(column, range.to));
  }

  /**
   * The applications with an event of one of the statuses
   *
   * @param {readonly ApplicationStatusEnum[]} statuses
   *
   * @returns {SQL<number>}
   */
  private applicationsWith(statuses: readonly ApplicationStatusEnum[]): SQL<number> {
    return sql<number>`count(distinct ${applicationEvents.application_id}) filter (where ${this.answeredWith(statuses)})`.mapWith(Number);
  }

  /**
   * Whether an application ever had an event of one of the statuses
   *
   * @param {readonly ApplicationStatusEnum[]} statuses
   *
   * @returns {SQL<boolean>}
   */
  private everReached(statuses: readonly ApplicationStatusEnum[]): SQL<boolean> {
    return sql<boolean>`bool_or(${this.answeredWith(statuses)})`;
  }

  /**
   * The records of one table by step: a moment cut to the hour or the day of a time zone, or a local date as it is
   *
   * @param {IStepQuery} query
   *
   * @returns {Promise<IDashboardStepCount[]>}
   */
  private async countSteps(query: IStepQuery): Promise<IDashboardStepCount[]> {
    const local = query.timeZone === undefined ? query.moment : sql`(${query.moment} at time zone ${query.timeZone})`;
    const at = sql<string>`to_char(date_trunc(${query.bucket}, ${local}), ${STEP_FORMATS[query.bucket]})`;

    return this.databaseService.db
      .select({ at, count: sql<number>`count(*)`.mapWith(Number) })
      .from(query.table)
      .where(query.where)
      .groupBy(sql`1`);
  }
}
