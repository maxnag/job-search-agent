import { z } from 'zod';

import {
  DEFAULT_VACANCY_PAGE_SIZE,
  SeniorityLevelEnum,
  SortOrderEnum,
  VACANCY_PAGE_SIZES,
  VacancyLastActionEnum,
  VacancyMatchVerdictEnum,
  VacancySortEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';

import type { IVacancySearchDefaults } from './vacancy-search-defaults.interface';

/**
 * Periods the list offers, in days
 *
 * @type {readonly number[]}
 */
export const VACANCY_PERIODS: readonly number[] = [1, 3, 7, 14, 30];

/**
 * What the list shows when its address names no filter: open positions in Israel and Ukraine, senior and above, that
 * fit or almost fit, not skipped and not opened by the owner, found in the last three days. A filter the owner clears is kept in the
 * address as an empty value (`country=`), so "any" stays apart from "the default"
 */
export const VACANCY_SEARCH_DEFAULTS: IVacancySearchDefaults = {
  stage: [VacancyStageEnum.LISTED, VacancyStageEnum.EXTRACTED],
  verdict: [VacancyMatchVerdictEnum.FIT, VacancyMatchVerdictEnum.ALMOST],
  country: DEFAULT_COUNTRIES,
  level: [SeniorityLevelEnum.SENIOR, SeniorityLevelEnum.STAFF, SeniorityLevelEnum.PRINCIPAL],
  lastAction: [VacancyLastActionEnum.INTERESTED, VacancyLastActionEnum.APPLIED, VacancyLastActionEnum.NONE],
  sinceDays: 3,
  viewed: false
};

/**
 * The set *Not Fit*: the defaults with any stage and any verdict — the positions the code screened out and the ones
 * that do not fit show up too
 */
export const VACANCY_SEARCH_NOT_FIT: IVacancySearchDefaults = { ...VACANCY_SEARCH_DEFAULTS, stage: [], verdict: [] };

/**
 * No default at all — a reset of every filter
 */
export const VACANCY_SEARCH_NONE: IVacancySearchDefaults = {
  stage: [],
  verdict: [],
  country: [],
  level: [],
  lastAction: [],
  sinceDays: undefined,
  viewed: true
};

/**
 * The list of a company page: every vacancy of the company in the countries of the search — an aggregator or a
 * worldwide company has thousands elsewhere
 */
export const VACANCY_SEARCH_COMPANY: IVacancySearchDefaults = { ...VACANCY_SEARCH_NONE, country: DEFAULT_COUNTRIES };

/**
 * A text of the query: trimmed, an empty one is no filter
 */
const text = z
  .string()
  .trim()
  .transform(value => value || undefined)
  .optional()
  .catch(undefined);

/**
 * A list of the query: missing — the default; present — its valid values, so an empty value means any. Unknown values
 * are dropped, never an error
 *
 * @param {z.ZodType<TItem>} item
 * @param {readonly TItem[]} defaults
 *
 * @template TItem
 *
 * @returns {z.ZodType<TItem[]>}
 */
function list<TItem>(item: z.ZodType<TItem>, defaults: readonly TItem[]) {
  return z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform(value =>
      value === undefined
        ? [...defaults]
        : [value].flat().flatMap(entry => {
            const parsed = item.safeParse(entry);

            return parsed.success ? [parsed.data] : [];
          })
    )
    .catch([...defaults]);
}

/**
 * A country code of the query, upper case
 */
const countryCode = z
  .string()
  .trim()
  .length(2)
  .transform(value => value.toUpperCase());

/**
 * Filters, order and page of a list of vacancies as the address of the page carries them, with the defaults of that
 * list. A wrong value falls back to its default — a hand-edited link never breaks the page
 *
 * @param {IVacancySearchDefaults} defaults
 *
 * @returns {z.ZodType}
 */
export function createVacancySearchSchema(defaults: IVacancySearchDefaults) {
  return z
    .object({
      stage: list(z.enum(VacancyStageEnum), defaults.stage),
      verdict: list(z.enum(VacancyMatchVerdictEnum), defaults.verdict),
      country: list(countryCode, defaults.country),
      level: list(z.enum(SeniorityLevelEnum), defaults.level),
      source_id: z.coerce.number().int().positive().optional().catch(undefined),
      city: text,
      work_mode: z.enum(WorkModeEnum).optional().catch(undefined),
      last_action: list(z.enum(VacancyLastActionEnum), defaults.lastAction),
      since_days: z
        .string()
        .optional()
        .transform(value => {
          if (value === undefined) {
            return defaults.sinceDays;
          }

          const days = +value;

          return VACANCY_PERIODS.includes(days) ? days : undefined;
        })
        .catch(defaults.sinceDays),
      q: text,
      reason: text,
      company: text,
      closed: z
        .literal('true')
        .transform(() => true)
        .optional()
        .catch(undefined),
      viewed: z
        .enum(['true', 'false'])
        .optional()
        .transform(value => (value === undefined ? defaults.viewed : value === 'true'))
        .catch(defaults.viewed),
      sort: z.enum(VacancySortEnum).default(VacancySortEnum.FIRST_SEEN_AT).catch(VacancySortEnum.FIRST_SEEN_AT),
      order: z.enum(SortOrderEnum).default(SortOrderEnum.DESC).catch(SortOrderEnum.DESC),
      page: z.coerce.number().int().positive().default(1).catch(1),
      page_size: z.coerce
        .number()
        .int()
        .refine(size => VACANCY_PAGE_SIZES.includes(size))
        .default(DEFAULT_VACANCY_PAGE_SIZE)
        .catch(DEFAULT_VACANCY_PAGE_SIZE)
    })
    .transform(({ source_id, work_mode, last_action, since_days, page_size, ...search }) => ({
      ...search,
      sourceId: source_id,
      workMode: work_mode,
      lastAction: last_action,
      sinceDays: since_days,
      pageSize: page_size
    }));
}

/**
 * Filters, order and page of the list of `/vacancies`
 */
export const vacancySearchSchema = createVacancySearchSchema(VACANCY_SEARCH_DEFAULTS);

/**
 * Filters, order and page of the list of vacancies
 */
export type VacancySearchType = z.output<typeof vacancySearchSchema>;
