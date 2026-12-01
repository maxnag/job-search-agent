import { ApplicationSortEnum, DEFAULT_VACANCY_PAGE_SIZE, SortOrderEnum } from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';

import { ACTIVE_APPLICATION_STATUSES, type ApplicationSearchType, applicationSearchSchema } from './application-search.schema';

/**
 * Read the filters of the list of applications from the query of the address
 *
 * @param {Record<string, string | string[] | undefined> | URLSearchParams} query
 *
 * @returns {ApplicationSearchType}
 */
export function parseApplicationSearch(query: Record<string, string | string[] | undefined> | URLSearchParams): ApplicationSearchType {
  if (query instanceof URLSearchParams) {
    const list = (key: string): string[] | undefined => (query.has(key) ? query.getAll(key) : undefined);

    return applicationSearchSchema.parse({
      ...Object.fromEntries(query),
      status: list('status'),
      channel: list('channel'),
      country: list('country')
    });
  }

  return applicationSearchSchema.parse(query);
}

/**
 * Write a repeated filter into the query of the address: nothing when it holds its defaults, one empty value when the
 * owner cleared a filter that has defaults — so the list does not fall back to them —, else each value
 *
 * @param {URLSearchParams} query
 * @param {string} key
 * @param {readonly string[]} values
 * @param {readonly string[]} defaults
 *
 * @returns {void}
 */
function appendList(query: URLSearchParams, key: string, values: readonly string[], defaults: readonly string[]): void {
  const isDefault = values.length === defaults.length && values.every(value => defaults.includes(value));

  if (isDefault) {
    return;
  }

  if (values.length === 0) {
    query.set(key, '');

    return;
  }

  for (const value of values) {
    query.append(key, value);
  }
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

  const single: [string, string | number | undefined][] = [
    ['q', search.q],
    ['since_days', search.sinceDays],
    ['sort', search.sort === ApplicationSortEnum.STATUS_AT ? undefined : search.sort],
    ['order', search.order === SortOrderEnum.DESC ? undefined : search.order],
    ['page', search.page === 1 ? undefined : search.page],
    ['page_size', search.pageSize === DEFAULT_VACANCY_PAGE_SIZE ? undefined : search.pageSize]
  ];

  for (const [key, value] of single) {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  }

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

  for (const [key, values] of [
    ['status', search.status],
    ['channel', search.channel],
    ['country', search.country]
  ] as const) {
    for (const value of values) {
      query.append(key, value);
    }
  }

  const single: [string, string | number | undefined][] = [
    ['q', search.q],
    ['since_days', search.sinceDays],
    ['sort', search.sort],
    ['order', search.order],
    ['page', search.page],
    ['page_size', search.pageSize]
  ];

  for (const [key, value] of single) {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  }

  return query;
}
