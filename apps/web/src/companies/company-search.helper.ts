import { CompanySortEnum, DEFAULT_VACANCY_PAGE_SIZE, SortOrderEnum } from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';

import { type CompanySearchType, companySearchSchema } from './company-search.schema';

/**
 * Read the filters of the list of companies from the query of the address
 *
 * @param {Record<string, string | string[] | undefined> | URLSearchParams} query
 *
 * @returns {CompanySearchType}
 */
export function parseCompanySearch(query: Record<string, string | string[] | undefined> | URLSearchParams): CompanySearchType {
  if (query instanceof URLSearchParams) {
    return companySearchSchema.parse({ ...Object.fromEntries(query), country: query.has('country') ? query.getAll('country') : undefined });
  }

  return companySearchSchema.parse(query);
}

/**
 * Write the filters of the list of companies as a query of the address. A default value is left out; countries the
 * owner cleared are written as one empty value, so the list does not fall back to the default countries
 *
 * @param {CompanySearchType} search
 *
 * @returns {URLSearchParams}
 */
export function toCompanyQuery(search: CompanySearchType): URLSearchParams {
  const query = new URLSearchParams();
  const isDefault =
    search.country.length === DEFAULT_COUNTRIES.length && search.country.every(country => DEFAULT_COUNTRIES.includes(country));

  if (!isDefault && search.country.length === 0) {
    query.set('country', '');
  }

  for (const country of isDefault ? [] : search.country) {
    query.append('country', country);
  }

  const single: [string, string | number | boolean | undefined][] = [
    ['q', search.q],
    ['matched', search.matched ? undefined : false],
    ['closed', search.closed],
    ['sort', search.sort === CompanySortEnum.MATCHED ? undefined : search.sort],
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
 * Write the filters of the list of companies as the query of the API — every filter in force
 *
 * @param {CompanySearchType} search
 *
 * @returns {URLSearchParams}
 */
export function toCompanyAPIQuery(search: CompanySearchType): URLSearchParams {
  const query = new URLSearchParams();

  for (const country of search.country) {
    query.append('country', country);
  }

  const single: [string, string | number | boolean | undefined][] = [
    ['q', search.q],
    ['matched', search.matched],
    ['closed', search.closed],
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
