import { DEFAULT_VACANCY_PAGE_SIZE, SortOrderEnum, VacancySortEnum } from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';

import type { IVacancySearchDefaults } from './vacancy-search-defaults.interface';
import { VACANCY_SEARCH_DEFAULTS, VACANCY_SEARCH_NONE, type VacancySearchType, createVacancySearchSchema } from './vacancy-search.schema';

/**
 * Read the filters of a list from the query of the address, with the defaults of that list
 *
 * @param {Record<string, string | string[] | undefined> | URLSearchParams} query
 * @param {IVacancySearchDefaults} [defaults] Those of `/vacancies` unless given
 *
 * @returns {VacancySearchType}
 */
export function parseVacancySearch(
  query: Record<string, string | string[] | undefined> | URLSearchParams,
  defaults: IVacancySearchDefaults = VACANCY_SEARCH_DEFAULTS
): VacancySearchType {
  const schema = createVacancySearchSchema(defaults);

  if (query instanceof URLSearchParams) {
    const record: Record<string, string | string[]> = {};

    for (const key of new Set(query.keys())) {
      const values = query.getAll(key);

      record[key] = values.length > 1 ? values : (values[0] ?? '');
    }

    return schema.parse(record);
  }

  return schema.parse(query);
}

/**
 * True when two lists hold the same values, order aside
 *
 * @param {readonly string[]} left
 * @param {readonly string[]} right
 *
 * @returns {boolean}
 */
function sameValues(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every(value => right.includes(value));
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
  const lists: [string, readonly string[], readonly string[]][] = [
    ['stage', search.stage, defaults.stage],
    ['verdict', search.verdict, defaults.verdict],
    ['country', search.country, defaults.country],
    ['level', search.level, defaults.level],
    ['last_action', search.lastAction, defaults.lastAction]
  ];

  for (const [key, values, defaults] of lists) {
    if (sameValues(values, defaults)) {
      continue;
    }

    if (values.length === 0) {
      query.set(key, '');
    }

    for (const value of values) {
      query.append(key, value);
    }
  }

  const single: [string, string | number | boolean | undefined][] = [
    ['source_id', search.sourceId],
    ['city', search.city],
    ['work_mode', search.workMode],
    ['since_days', search.sinceDays === defaults.sinceDays ? undefined : (search.sinceDays ?? '')],
    ['q', search.q],
    ['reason', search.reason],
    ['company', search.company],
    ['closed', search.closed],
    ['viewed', search.viewed === defaults.viewed ? undefined : search.viewed],
    ['sort', search.sort === VacancySortEnum.FIRST_SEEN_AT ? undefined : search.sort],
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

  for (const [key, values] of [
    ['stage', search.stage],
    ['verdict', search.verdict],
    ['country', search.country],
    ['level', search.level],
    ['last_action', search.lastAction]
  ] as const) {
    for (const value of values) {
      query.append(key, value);
    }
  }

  const single: [string, string | number | boolean | undefined][] = [
    ['source_id', search.sourceId],
    ['city', search.city],
    ['work_mode', search.workMode],
    ['since_days', search.sinceDays],
    ['q', search.q],
    ['reason', search.reason],
    ['company', search.company],
    ['company_key', companyKey],
    ['closed', search.closed],
    ['viewed', search.viewed ? undefined : false],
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
