import { ApplicationSortEnum, DEFAULT_LIST_PAGE_SIZE, SortOrderEnum } from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';
import { appendAll, appendList, setValues, unlessDefault } from '@/search/query-writer.helper';
import type { SearchParamsType } from '@/search/search-params.type';

import { ACTIVE_APPLICATION_STATUSES, type ApplicationSearchType, applicationSearchSchema } from './application-search.schema';

/**
 * Read the filters of the list of applications from the query of the address
 *
 * @param {SearchParamsType} query
 *
 * @returns {ApplicationSearchType}
 */
export function parseApplicationSearch(query: SearchParamsType): ApplicationSearchType {
  return applicationSearchSchema.parse(query);
}

/**
 * Write the filters of the list of applications as a query of the address. A default value is left out; statuses or
 * countries the owner cleared are written as one empty value, so the list does not fall back to the default ones
 *
 * @param {ApplicationSearchType} search
 *
 * @returns {URLSearchParams}
 */
export function toApplicationQuery(search: ApplicationSearchType): URLSearchParams {
  const query = new URLSearchParams();

  appendList(query, 'status', search.status, ACTIVE_APPLICATION_STATUSES);
  appendList(query, 'channel', search.channel, []);
  appendList(query, 'country', search.country, DEFAULT_COUNTRIES);
  setValues(query, [
    ['q', search.q],
    ['since_days', search.sinceDays],
    ['viewed', unlessDefault(search.viewed, false)],
    ['sort', unlessDefault(search.sort, ApplicationSortEnum.STATUS_AT)],
    ['order', unlessDefault(search.order, SortOrderEnum.DESC)],
    ['page', unlessDefault(search.page, 1)],
    ['page_size', unlessDefault(search.pageSize, DEFAULT_LIST_PAGE_SIZE)]
  ]);

  return query;
}

/**
 * Write the filters of the list of applications as the query of the API — every filter in force
 *
 * @param {ApplicationSearchType} search
 *
 * @returns {URLSearchParams}
 */
export function toApplicationAPIQuery(search: ApplicationSearchType): URLSearchParams {
  const query = new URLSearchParams();

  appendAll(query, 'status', search.status);
  appendAll(query, 'channel', search.channel);
  appendAll(query, 'country', search.country);
  setValues(query, [
    ['q', search.q],
    ['since_days', search.sinceDays],
    ['viewed', search.viewed ? undefined : false],
    ['sort', search.sort],
    ['order', search.order],
    ['page', search.page],
    ['page_size', search.pageSize]
  ]);

  return query;
}
