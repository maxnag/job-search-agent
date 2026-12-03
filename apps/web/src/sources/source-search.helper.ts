import { SortOrderEnum, SourceCandidateSortEnum, SourceCandidateStatusEnum } from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';

import { DEFAULT_SOURCE_ORDER } from './source-order.constants';
import { type SourceSearchType, sourceSearchSchema } from './source-search.schema';
import { SourceTabEnum } from './source-tab.enum';

/**
 * Read the tab and the filters of the section from the query of the address
 *
 * @param {Record<string, string | string[] | undefined>} query
 *
 * @returns {SourceSearchType}
 */
export function parseSourceSearch(query: Record<string, string | string[] | undefined>): SourceSearchType {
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
  const values: [string, string | boolean | undefined][] = [
    ['tab', search.tab === SourceTabEnum.SOURCES ? undefined : search.tab],
    ['status', search.status],
    ['fetch_mode', search.fetchMode],
    ['active', search.active === true ? undefined : (search.active ?? '')],
    ['candidate_status', search.candidateStatus === SourceCandidateStatusEnum.PROPOSED ? undefined : (search.candidateStatus ?? '')],
    ['sort', search.sort === DEFAULT_SOURCE_ORDER.sort ? undefined : search.sort],
    ['order', search.order === DEFAULT_SOURCE_ORDER.order ? undefined : search.order],
    ['candidate_sort', search.candidateSort === SourceCandidateSortEnum.CHECKED_AT ? undefined : search.candidateSort],
    ['candidate_order', search.candidateOrder === SortOrderEnum.DESC ? undefined : search.candidateOrder]
  ];

  for (const [key, value] of values) {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  }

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

  for (const country of DEFAULT_COUNTRIES) {
    query.append('country', country);
  }

  for (const [key, value] of [
    ['status', search.status],
    ['fetch_mode', search.fetchMode],
    ['active', search.active],
    ['sort', search.sort],
    ['order', search.order]
  ] as const) {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  }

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

  if (search.candidateStatus !== undefined) {
    query.set('status', search.candidateStatus);
  }

  return query;
}
