import { Injectable } from '@nestjs/common';
import { type AnyColumn, type SQL, and, asc, count, desc, eq, exists, gte, ilike, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';

import { profiles, resumes, sources, vacancies, vacancyActions, vacancyMatches, viewedRecords } from '@job-agent/db';
import { SortOrderEnum, VacancyLastActionEnum, VacancySortEnum, VacancyStageEnum, ViewedKindEnum } from '@job-agent/shared';

import { DatabaseService } from '../../database/services/database.service.js';
import type { IMatchReason } from '../../matching/interfaces/match-reason.interface.js';
import { isViewed, viewedJoin } from '../../viewed-api/helpers/viewed-record.helper.js';
import { companyKey } from '../helpers/company-key.helper.js';
import type { IVacancyReportFilter } from '../interfaces/vacancy-report-filter.interface.js';
import type { IVacancyReportPage, IVacancyReportPageRequest } from '../interfaces/vacancy-report-page.interface.js';
import type { IVacancyReportData } from '../interfaces/vacancy-report.interface.js';

/**
 * Characters `LIKE` reads as wildcards or as its escape
 *
 * @type {RegExp}
 */
const LIKE_SPECIAL = /[\\%_]/g;

/**
 * A query that may be the id of a vacancy: digits only
 *
 * @type {RegExp}
 */
const VACANCY_ID_QUERY = /^\d+$/;

/**
 * The largest id a vacancy can have — its column is `integer`
 *
 * @type {number}
 */
const MAX_VACANCY_ID = 2_147_483_647;

/**
 * The column each sort of the list orders by
 *
 * @type {Readonly<Record<VacancySortEnum, AnyColumn>>}
 */
const SORT_COLUMNS: Readonly<Record<VacancySortEnum, AnyColumn>> = {
  [VacancySortEnum.ID]: vacancies.vacancy_id,
  [VacancySortEnum.FIRST_SEEN_AT]: vacancies.vacancy_first_seen_at,
  [VacancySortEnum.TITLE]: vacancies.vacancy_title,
  [VacancySortEnum.COMPANY]: vacancies.vacancy_company
};

/**
 * Reads what the report of the vacancies shows
 */
@Injectable()
export class VacancyReportRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Sources, the vacancies of theirs the filter selects and the verdicts of those vacancies against the current resume
   * versions; closed vacancies only when the filter asks for them
   *
   * @param {IVacancyReportFilter} [filter]
   *
   * @returns {Promise<IVacancyReportData>}
   */
  async findAll(filter: IVacancyReportFilter = {}): Promise<IVacancyReportData> {
    const { db } = this.databaseService;
    const bySource = filter.sourceIds?.length ? inArray(sources.source_id, [...filter.sourceIds]) : undefined;
    const ranked = db
      .select({
        vacancyId: vacancies.vacancy_id,
        sourceId: vacancies.source_id,
        title: vacancies.vacancy_title,
        company: vacancies.vacancy_company,
        city: vacancies.vacancy_city,
        country: vacancies.vacancy_country,
        workMode: vacancies.vacancy_work_mode,
        stage: vacancies.vacancy_stage,
        skipReason: vacancies.vacancy_skip_reason,
        url: vacancies.vacancy_url,
        textURL: vacancies.vacancy_text_url,
        firstSeenAt: vacancies.vacancy_first_seen_at,
        rank: sql<number>`row_number() over (partition by ${vacancies.source_id} order by ${vacancies.vacancy_id} desc)`.as('vacancy_rank')
      })
      .from(vacancies)
      .where(and(...this.vacancyConditions(filter)))
      .as('ranked');
    const withinLimit = filter.limit === undefined ? undefined : lte(ranked.rank, filter.limit);
    const [sourceRows, vacancyRows, matchRows] = await Promise.all([
      db
        .select({
          sourceId: sources.source_id,
          name: sources.source_name,
          url: sources.source_url,
          fetchMode: sources.source_fetch_mode,
          isActive: sources.source_is_active,
          status: sources.source_status,
          lastScanAt: sources.source_last_scan_at,
          lastError: sources.source_last_error
        })
        .from(sources)
        .where(bySource)
        .orderBy(asc(sources.source_id)),
      db
        .select({
          vacancyId: ranked.vacancyId,
          sourceId: ranked.sourceId,
          title: ranked.title,
          company: ranked.company,
          city: ranked.city,
          country: ranked.country,
          workMode: ranked.workMode,
          stage: ranked.stage,
          skipReason: ranked.skipReason,
          url: ranked.url,
          textURL: ranked.textURL,
          firstSeenAt: ranked.firstSeenAt
        })
        .from(ranked)
        .where(withinLimit)
        .orderBy(asc(ranked.vacancyId)),
      db
        .select({
          vacancyId: vacancyMatches.vacancy_id,
          profileName: profiles.profile_name,
          verdict: vacancyMatches.vacancy_match_verdict,
          reasons: vacancyMatches.vacancy_match_reasons
        })
        .from(vacancyMatches)
        .innerJoin(resumes, and(eq(resumes.resume_id, vacancyMatches.resume_id), sql`${resumes.resume_is_current}`))
        .innerJoin(profiles, eq(profiles.profile_id, resumes.profile_id))
        .where(inArray(vacancyMatches.vacancy_id, db.select({ vacancyId: ranked.vacancyId }).from(ranked).where(withinLimit)))
        .orderBy(asc(profiles.profile_name))
    ]);

    return {
      sources: sourceRows,
      vacancies: vacancyRows,
      matches: matchRows.map(row => ({ ...row, reasons: row.reasons as unknown as IMatchReason[] }))
    };
  }

  /**
   * One page of the positions the filter selects, in the order asked for — the newest first among equals — with the
   * number of all of them, the latest choice about each and their verdicts against the current resume versions
   *
   * @param {IVacancyReportFilter} filter `limit` is ignored — the page sets the size
   * @param {IVacancyReportPageRequest} request
   *
   * @returns {Promise<IVacancyReportPage>}
   */
  async findPage(filter: IVacancyReportFilter, request: IVacancyReportPageRequest): Promise<IVacancyReportPage> {
    const { db } = this.databaseService;
    const latestActions = db
      .selectDistinctOn([vacancyActions.vacancy_id], { vacancyId: vacancyActions.vacancy_id, kind: vacancyActions.vacancy_action_kind })
      .from(vacancyActions)
      .orderBy(asc(vacancyActions.vacancy_id), desc(vacancyActions.vacancy_action_id))
      .as('latest_actions');
    const where = and(
      ...this.vacancyConditions(filter),
      this.lastActionCondition(latestActions.kind, filter.lastActions),
      filter.viewed === false ? isNull(viewedRecords.viewed_record_id) : undefined
    );
    const direction = request.order === SortOrderEnum.ASC ? asc : desc;
    const [rows, [counted]] = await Promise.all([
      db
        .select({
          vacancyId: vacancies.vacancy_id,
          title: vacancies.vacancy_title,
          company: vacancies.vacancy_company,
          companyKey: companyKey(),
          city: vacancies.vacancy_city,
          country: vacancies.vacancy_country,
          workMode: vacancies.vacancy_work_mode,
          level: vacancies.vacancy_level,
          stage: vacancies.vacancy_stage,
          skipReason: vacancies.vacancy_skip_reason,
          sourceName: sources.source_name,
          firstSeenAt: vacancies.vacancy_first_seen_at,
          lastAction: latestActions.kind,
          isViewed: isViewed()
        })
        .from(vacancies)
        .innerJoin(sources, eq(sources.source_id, vacancies.source_id))
        .leftJoin(latestActions, eq(latestActions.vacancyId, vacancies.vacancy_id))
        .leftJoin(viewedRecords, viewedJoin(ViewedKindEnum.VACANCY, vacancies.vacancy_id))
        .where(where)
        .orderBy(direction(SORT_COLUMNS[request.sort]), desc(vacancies.vacancy_id))
        .limit(request.pageSize)
        .offset((request.page - 1) * request.pageSize),
      db
        .select({ total: count() })
        .from(vacancies)
        .leftJoin(latestActions, eq(latestActions.vacancyId, vacancies.vacancy_id))
        .leftJoin(viewedRecords, viewedJoin(ViewedKindEnum.VACANCY, vacancies.vacancy_id))
        .where(where)
    ]);
    const vacancyIds = rows.map(row => row.vacancyId);
    const matches =
      vacancyIds.length === 0
        ? []
        : await db
            .select({
              vacancyId: vacancyMatches.vacancy_id,
              profileName: profiles.profile_name,
              verdict: vacancyMatches.vacancy_match_verdict,
              reasons: vacancyMatches.vacancy_match_reasons
            })
            .from(vacancyMatches)
            .innerJoin(resumes, and(eq(resumes.resume_id, vacancyMatches.resume_id), sql`${resumes.resume_is_current}`))
            .innerJoin(profiles, eq(profiles.profile_id, resumes.profile_id))
            .where(inArray(vacancyMatches.vacancy_id, vacancyIds))
            .orderBy(asc(profiles.profile_name));

    return {
      total: counted?.total ?? 0,
      vacancies: rows,
      matches: matches.map(match => ({ ...match, reasons: match.reasons as unknown as IMatchReason[] }))
    };
  }

  /**
   * The latest choice about the position is one of those asked for, or there is none when `none` is asked for
   *
   * @param {AnyColumn} latestKind
   * @param {readonly VacancyLastActionEnum[]} [lastActions]
   *
   * @returns {SQL | undefined}
   */
  private lastActionCondition(latestKind: AnyColumn, lastActions?: readonly VacancyLastActionEnum[]): SQL | undefined {
    if (!lastActions?.length) {
      return undefined;
    }

    const kinds = lastActions.filter(action => action !== VacancyLastActionEnum.NONE);

    return or(
      lastActions.includes(VacancyLastActionEnum.NONE) ? isNull(latestKind) : undefined,
      kinds.length ? inArray(latestKind, kinds) : undefined
    );
  }

  /**
   * The conditions of the filter on a vacancy row
   *
   * @param {IVacancyReportFilter} filter
   *
   * @returns {(SQL | undefined)[]}
   */
  private vacancyConditions(filter: IVacancyReportFilter): (SQL | undefined)[] {
    const showsClosed = filter.closed === true || filter.stages?.includes(VacancyStageEnum.CLOSED) === true;

    return [
      filter.sourceIds?.length ? inArray(vacancies.source_id, [...filter.sourceIds]) : undefined,
      filter.stages?.length ? inArray(vacancies.vacancy_stage, [...filter.stages]) : undefined,
      showsClosed ? undefined : ne(vacancies.vacancy_stage, VacancyStageEnum.CLOSED),
      filter.verdicts?.length ? this.currentMatch(inArray(vacancyMatches.vacancy_match_verdict, [...filter.verdicts])) : undefined,
      filter.reason === undefined ? undefined : this.reasonCondition(filter.reason),
      filter.country === undefined ? undefined : eq(vacancies.vacancy_country, filter.country.toUpperCase()),
      filter.workMode === undefined ? undefined : eq(vacancies.vacancy_work_mode, filter.workMode),
      filter.city === undefined ? undefined : ilike(vacancies.vacancy_city, filter.city.replace(LIKE_SPECIAL, '\\$&')),
      filter.level === undefined ? undefined : eq(vacancies.vacancy_level, filter.level),
      filter.countries?.length
        ? inArray(
            vacancies.vacancy_country,
            filter.countries.map(country => country.toUpperCase())
          )
        : undefined,
      filter.levels?.length ? inArray(vacancies.vacancy_level, [...filter.levels]) : undefined,
      filter.query === undefined ? undefined : this.queryCondition(filter.query),
      filter.title === undefined ? undefined : ilike(vacancies.vacancy_title, this.containing(filter.title)),
      filter.company === undefined ? undefined : ilike(vacancies.vacancy_company, this.containing(filter.company)),
      filter.companyKey === undefined ? undefined : eq(companyKey(), filter.companyKey),
      filter.sinceDays === undefined
        ? undefined
        : gte(vacancies.vacancy_first_seen_at, sql`now() - make_interval(days => ${filter.sinceDays})`)
    ];
  }

  /**
   * The title or the company contains the text; a text of digits also finds the vacancy with that id
   *
   * @param {string} text
   *
   * @returns {SQL | undefined}
   */
  private queryCondition(text: string): SQL | undefined {
    const id = VACANCY_ID_QUERY.test(text) ? +text : undefined;

    return or(
      id !== undefined && id <= MAX_VACANCY_ID ? eq(vacancies.vacancy_id, id) : undefined,
      ilike(vacancies.vacancy_title, this.containing(text)),
      ilike(vacancies.vacancy_company, this.containing(text))
    );
  }

  /**
   * The skip reason, or a finding of a verdict against a current resume, contains the text
   *
   * @param {string} text
   *
   * @returns {SQL | undefined}
   */
  private reasonCondition(text: string): SQL | undefined {
    const pattern = this.containing(text);

    return or(
      ilike(vacancies.vacancy_skip_reason, pattern),
      this.currentMatch(
        sql`exists (select 1 from jsonb_array_elements(${vacancyMatches.vacancy_match_reasons}) as finding where finding ->> 'message' ilike ${pattern})`
      )
    );
  }

  /**
   * The vacancy has a verdict against the current resume of some profile that meets the condition
   *
   * @param {SQL} condition
   *
   * @returns {SQL}
   */
  private currentMatch(condition: SQL): SQL {
    return exists(
      this.databaseService.db
        .select({ vacancyId: vacancyMatches.vacancy_id })
        .from(vacancyMatches)
        .innerJoin(resumes, and(eq(resumes.resume_id, vacancyMatches.resume_id), sql`${resumes.resume_is_current}`))
        .where(and(eq(vacancyMatches.vacancy_id, vacancies.vacancy_id), condition))
    );
  }

  /**
   * A `LIKE` pattern of the text anywhere, its wildcards taken literally
   *
   * @param {string} text
   *
   * @returns {string}
   */
  private containing(text: string): string {
    return `%${text.replace(LIKE_SPECIAL, '\\$&')}%`;
  }
}
