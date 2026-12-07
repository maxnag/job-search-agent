import { CompanySortEnum, DEFAULT_LIST_PAGE_SIZE, SortOrderEnum } from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';
import { appendAll, appendList, setValues, unlessDefault } from '@/search/query-writer.helper';
import type { SearchParamsType } from '@/search/search-params.type';

import { type CompanySearchType, companySearchSchema } from './company-search.schema';

/**
 * Read the filters of the list of companies from the query of the address
 *
 * @param {SearchParamsType} query
 *
 * @returns {CompanySearchType}
 */
export function parseCompanySearch(query: SearchParamsType): CompanySearchType {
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

  appendList(query, 'country', search.country, DEFAULT_COUNTRIES);
  setValues(query, [
    ['q', search.q],
    ['matched', search.matched ? undefined : false],
    ['closed', search.closed],
    ['sort', unlessDefault(search.sort, CompanySortEnum.MATCHED)],
    ['order', unlessDefault(search.order, SortOrderEnum.DESC)],
    ['page', unlessDefault(search.page, 1)],
    ['page_size', unlessDefault(search.pageSize, DEFAULT_LIST_PAGE_SIZE)]
  ]);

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

  appendAll(query, 'country', search.country);
  setValues(query, [
    ['q', search.q],
    ['matched', search.matched],
    ['closed', search.closed],
    ['sort', search.sort],
    ['order', search.order],
    ['page', search.page],
    ['page_size', search.pageSize]
  ]);

  return query;
}
