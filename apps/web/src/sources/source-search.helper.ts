import { SortOrderEnum, SourceCandidateSortEnum, SourceCandidateStatusEnum } from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';
import { appendAll, setValues, unlessDefault } from '@/search/query-writer.helper';
import type { SearchParamsType } from '@/search/search-params.type';

import { DEFAULT_SOURCE_ORDER } from './source-order.constants';
import { type SourceSearchType, sourceSearchSchema } from './source-search.schema';
import { SourceTabEnum } from './source-tab.enum';

/**
 * Read the tab and the filters of the section from the query of the address
 *
 * @param {SearchParamsType} query
 *
 * @returns {SourceSearchType}
 */
export function parseSourceSearch(query: SearchParamsType): SourceSearchType {
  return sourceSearchSchema.parse(query);
}

/**
 * Write the tab and the filters as a query of the address; the defaults are left out, the switch cleared to any is
 * written as an empty value
 *
 * @param {SourceSearchType} search
 *
 * @returns {URLSearchParams}
 */
export function toSourceQuery(search: SourceSearchType): URLSearchParams {
  const query = new URLSearchParams();

  setValues(query, [
    ['tab', unlessDefault(search.tab, SourceTabEnum.SOURCES)],
    ['status', search.status],
    ['fetch_mode', search.fetchMode],
    ['active', search.active === true ? undefined : (search.active ?? '')],
    ['candidate_status', search.candidateStatus === SourceCandidateStatusEnum.PROPOSED ? undefined : (search.candidateStatus ?? '')],
    ['sort', unlessDefault(search.sort, DEFAULT_SOURCE_ORDER.sort)],
    ['order', unlessDefault(search.order, DEFAULT_SOURCE_ORDER.order)],
    ['candidate_sort', unlessDefault(search.candidateSort, SourceCandidateSortEnum.CHECKED_AT)],
    ['candidate_order', unlessDefault(search.candidateOrder, SortOrderEnum.DESC)]
  ]);

  return query;
}

/**
 * The query of `GET /api/sources` for the filters; the vacancies are counted in the default countries — those the
 * links to the list of vacancies open
 *
 * @param {SourceSearchType} search
 *
 * @returns {URLSearchParams}
 */
export function toSourceAPIQuery(search: SourceSearchType): URLSearchParams {
  const query = new URLSearchParams();

  appendAll(query, 'country', DEFAULT_COUNTRIES);
  setValues(query, [
    ['status', search.status],
    ['fetch_mode', search.fetchMode],
    ['active', search.active],
    ['sort', search.sort],
    ['order', search.order]
  ]);

  return query;
}

/**
 * The query of `GET /api/sources/candidates` for the filters
 *
 * @param {SourceSearchType} search
 *
 * @returns {URLSearchParams}
 */
export function toCandidateAPIQuery(search: SourceSearchType): URLSearchParams {
  const query = new URLSearchParams({ sort: search.candidateSort, order: search.candidateOrder });

  setValues(query, [['status', search.candidateStatus]]);

  return query;
}
