import { DEFAULT_LIST_PAGE_SIZE, SortOrderEnum, VacancySortEnum } from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';
import { appendAll, appendList, setValues, unlessDefault } from '@/search/query-writer.helper';
import type { SearchParamsType } from '@/search/search-params.type';

import type { IVacancySearchDefaults } from './vacancy-search-defaults.interface';
import { VACANCY_SEARCH_DEFAULTS, VACANCY_SEARCH_NONE, type VacancySearchType, createVacancySearchSchema } from './vacancy-search.schema';

/**
 * Read the filters of a list from the query of the address, with the defaults of that list
 *
 * @param {SearchParamsType} query
 * @param {IVacancySearchDefaults} [defaults] Those of `/vacancies` unless given
 *
 * @returns {VacancySearchType}
 */
export function parseVacancySearch(query: SearchParamsType, defaults: IVacancySearchDefaults = VACANCY_SEARCH_DEFAULTS): VacancySearchType {
  return createVacancySearchSchema(defaults).parse(query);
}

/**
 * Write the filters of a list as a query of the address. A default value is left out, so a link stays short; a list
 * the owner emptied is written as one empty value, so it does not fall back to its default
 *
 * @param {VacancySearchType} search
 * @param {IVacancySearchDefaults} [defaults] Those of `/vacancies` unless given
 *
 * @returns {URLSearchParams}
 */
export function toVacancyQuery(search: VacancySearchType, defaults: IVacancySearchDefaults = VACANCY_SEARCH_DEFAULTS): URLSearchParams {
  const query = new URLSearchParams();

  appendList(query, 'stage', search.stage, defaults.stage);
  appendList(query, 'verdict', search.verdict, defaults.verdict);
  appendList(query, 'country', search.country, defaults.country);
  appendList(query, 'level', search.level, defaults.level);
  appendList(query, 'last_action', search.lastAction, defaults.lastAction);
  setValues(query, [
    ['source_id', search.sourceId],
    ['city', search.city],
    ['work_mode', search.workMode],
    ['since_days', search.sinceDays === defaults.sinceDays ? undefined : (search.sinceDays ?? '')],
    ['q', search.q],
    ['company', search.company],
    ['viewed', unlessDefault(search.viewed, defaults.viewed)],
    ['sort', unlessDefault(search.sort, VacancySortEnum.FIRST_SEEN_AT)],
    ['order', unlessDefault(search.order, SortOrderEnum.DESC)],
    ['page', unlessDefault(search.page, 1)],
    ['page_size', unlessDefault(search.pageSize, DEFAULT_LIST_PAGE_SIZE)]
  ]);

  return query;
}

/**
 * Write the filters of the list as the query of the API: every filter in force, the defaults included, and nothing
 * for a filter set to any — the API knows no defaults of the page. A company page adds the key of its company
 *
 * @param {VacancySearchType} search
 * @param {string} [companyKey]
 *
 * @returns {URLSearchParams}
 */
export function toVacancyAPIQuery(search: VacancySearchType, companyKey?: string): URLSearchParams {
  const query = new URLSearchParams();

  appendAll(query, 'stage', search.stage);
  appendAll(query, 'verdict', search.verdict);
  appendAll(query, 'country', search.country);
  appendAll(query, 'level', search.level);
  appendAll(query, 'last_action', search.lastAction);
  setValues(query, [
    ['source_id', search.sourceId],
    ['city', search.city],
    ['work_mode', search.workMode],
    ['since_days', search.sinceDays],
    ['q', search.q],
    ['company', search.company],
    ['company_key', companyKey],
    ['viewed', search.viewed ? undefined : false],
    ['sort', search.sort],
    ['order', search.order],
    ['page', search.page],
    ['page_size', search.pageSize]
  ]);

  return query;
}

/**
 * Address of the list of vacancies of one source: its open vacancies in the default countries, every other default
 * of the list written as cleared
 *
 * @param {number} sourceId
 *
 * @returns {string}
 */
export function sourceVacanciesHref(sourceId: number): string {
  const search = parseVacancySearch({ source_id: String(sourceId) }, { ...VACANCY_SEARCH_NONE, country: DEFAULT_COUNTRIES });

  return `/vacancies?${toVacancyQuery(search).toString()}`;
}
