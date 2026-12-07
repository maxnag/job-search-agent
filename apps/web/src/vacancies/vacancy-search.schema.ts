import { z } from 'zod';

import {
  SeniorityLevelEnum,
  VacancyLastActionEnum,
  VacancyMatchVerdictEnum,
  VacancySortEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';
import { countryCode, enumOr, listOf, pageNumber, pageSize, searchText, sortOrder } from '@/search/search-fields.schema';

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
      stage: listOf(z.enum(VacancyStageEnum), defaults.stage),
      verdict: listOf(z.enum(VacancyMatchVerdictEnum), defaults.verdict),
      country: listOf(countryCode(), defaults.country),
      level: listOf(z.enum(SeniorityLevelEnum), defaults.level),
      source_id: z.coerce.number().int().positive().optional().catch(undefined),
      city: searchText(),
      work_mode: z.enum(WorkModeEnum).optional().catch(undefined),
      last_action: listOf(z.enum(VacancyLastActionEnum), defaults.lastAction),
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
      q: searchText(),
      company: searchText(),
      viewed: z
        .enum(['true', 'false'])
        .optional()
        .transform(value => (value === undefined ? defaults.viewed : value === 'true'))
        .catch(defaults.viewed),
      sort: enumOr(VacancySortEnum, VacancySortEnum.FIRST_SEEN_AT),
      order: sortOrder(),
      page: pageNumber(),
      page_size: pageSize()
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
