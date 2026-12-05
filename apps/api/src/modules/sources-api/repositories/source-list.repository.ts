import { Injectable } from '@nestjs/common';
import { type AnyColumn, type SQL, and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';

import { sourceCandidates, sources, vacancies, viewedRecords } from '@job-agent/db';
import {
  SortOrderEnum,
  SourceCandidateSortEnum,
  type SourceCandidateStatusEnum,
  SourceSortEnum,
  VacancyStageEnum,
  ViewedKindEnum
} from '@job-agent/shared';

import type { ISortRequest } from '../../../common/interfaces/sort-request.interface.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { bestVerdicts } from '../../report/helpers/best-verdicts.helper.js';
import { isGroupViewed, isViewed, viewedJoin } from '../../viewed-api/helpers/viewed-record.helper.js';
import type { ISourceListFilter } from '../interfaces/source-list-filter.interface.js';
import type { ISourceCandidateRow, ISourceListRow } from '../interfaces/source-list-row.interface.js';

/**
 * What each sort of the sources orders by
 *
 * @type {Readonly<Record<SourceSortEnum, SQL>>}
 */
const SOURCE_SORTS: Readonly<Record<SourceSortEnum, SQL>> = {
  [SourceSortEnum.ID]: sql`${sources.source_id}`,
  [SourceSortEnum.NAME]: sql`lower(${sources.source_name})`
};

/**
 * The column each sort of the candidates orders by
 *
 * @type {Readonly<Record<SourceCandidateSortEnum, AnyColumn>>}
 */
const CANDIDATE_SORTS: Readonly<Record<SourceCandidateSortEnum, AnyColumn>> = {
  [SourceCandidateSortEnum.ID]: sourceCandidates.source_candidate_id,
  [SourceCandidateSortEnum.CHECKED_AT]: sourceCandidates.source_candidate_checked_at
};

/**
 * Reads the sources and the discovery candidates for the web UI
 */
@Injectable()
export class SourceListRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Every source the filter selects, switched-off ones too, with what its vacancies count — the open, fit and almost
   * ones in the countries of the filter, if any; in the order asked for
   *
   * @param {ISourceListFilter} filter
   * @param {ISortRequest<SourceSortEnum>} request
   *
   * @returns {Promise<ISourceListRow[]>}
   */
  async findAll(filter: ISourceListFilter, request: ISortRequest<SourceSortEnum>): Promise<ISourceListRow[]> {
    const { db } = this.databaseService;
    const direction = request.order === SortOrderEnum.ASC ? asc : desc;
    const best = bestVerdicts(db);
    const inCountries = filter.countries?.length
      ? inArray(
          vacancies.vacancy_country,
          filter.countries.map(country => country.toUpperCase())
        )
      : sql`true`;
    const open = sql`${vacancies.vacancy_stage} <> ${VacancyStageEnum.CLOSED} and ${inCountries}`;

    return db
      .select({
        sourceId: sources.source_id,
        name: sources.source_name,
        url: sources.source_url,
        fetchMode: sources.source_fetch_mode,
        isActive: sources.source_is_active,
        status: sources.source_status,
        lastScanAt: sources.source_last_scan_at,
        lastError: sources.source_last_error,
        lastVacancyAt: sql<Date | null>`max(${vacancies.vacancy_first_seen_at})`.mapWith(vacancies.vacancy_first_seen_at),
        vacancies: count(vacancies.vacancy_id),
        openVacancies: sql<number>`count(${vacancies.vacancy_id}) filter (where ${open})`.mapWith(Number),
        fit: sql<number>`count(*) filter (where ${open} and coalesce(${best.fit}, false))`.mapWith(Number),
        almost:
          sql<number>`count(*) filter (where ${open} and coalesce(${best.almost}, false) and not coalesce(${best.fit}, false))`.mapWith(
            Number
          ),
        isViewed: isGroupViewed()
      })
      .from(sources)
      .leftJoin(vacancies, eq(vacancies.source_id, sources.source_id))
      .leftJoin(best, eq(best.vacancyId, vacancies.vacancy_id))
      .leftJoin(viewedRecords, viewedJoin(ViewedKindEnum.SOURCE, sources.source_id))
      .where(and(...this.conditions(filter)))
      .groupBy(sources.source_id)
      .orderBy(direction(SOURCE_SORTS[request.sort]), asc(sources.source_id));
  }

  /**
   * The boards the discovery found, in the order asked for, with the source each added one became
   *
   * @param {ISortRequest<SourceCandidateSortEnum>} request
   * @param {SourceCandidateStatusEnum} [status]
   *
   * @returns {Promise<ISourceCandidateRow[]>}
   */
  async findCandidates(request: ISortRequest<SourceCandidateSortEnum>, status?: SourceCandidateStatusEnum): Promise<ISourceCandidateRow[]> {
    const direction = request.order === SortOrderEnum.ASC ? asc : desc;

    return this.databaseService.db
      .select({
        sourceCandidateId: sourceCandidates.source_candidate_id,
        atsKind: sourceCandidates.source_candidate_ats_kind,
        atsRegion: sourceCandidates.source_candidate_ats_region,
        board: sourceCandidates.source_candidate_board,
        company: sourceCandidates.source_candidate_company,
        status: sourceCandidates.source_candidate_status,
        positions: sourceCandidates.source_candidate_positions,
        matching: sourceCandidates.source_candidate_matching,
        unknown: sourceCandidates.source_candidate_unknown,
        examples: sourceCandidates.source_candidate_examples,
        checkedAt: sourceCandidates.source_candidate_checked_at,
        notifiedAt: sourceCandidates.source_candidate_notified_at,
        sourceId: sources.source_id,
        sourceName: sources.source_name,
        isViewed: isViewed()
      })
      .from(sourceCandidates)
      .leftJoin(sources, eq(sources.source_id, sourceCandidates.source_id))
      .leftJoin(viewedRecords, viewedJoin(ViewedKindEnum.SOURCE_CANDIDATE, sourceCandidates.source_candidate_id))
      .where(status === undefined ? undefined : eq(sourceCandidates.source_candidate_status, status))
      .orderBy(direction(CANDIDATE_SORTS[request.sort]), asc(sourceCandidates.source_candidate_id));
  }

  /**
   * The conditions of the filter on a source row
   *
   * @param {ISourceListFilter} filter
   *
   * @returns {(SQL | undefined)[]}
   */
  private conditions(filter: ISourceListFilter): (SQL | undefined)[] {
    return [
      filter.status === undefined ? undefined : eq(sources.source_status, filter.status),
      filter.fetchMode === undefined ? undefined : eq(sources.source_fetch_mode, filter.fetchMode),
      filter.active === undefined ? undefined : eq(sources.source_is_active, filter.active)
    ];
  }
}
