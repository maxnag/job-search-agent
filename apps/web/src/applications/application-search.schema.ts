import { z } from 'zod';

import {
  APPLICATION_NO_CHANNEL,
  ApplicationChannelEnum,
  ApplicationSortEnum,
  ApplicationStatusEnum,
  DEFAULT_VACANCY_PAGE_SIZE,
  SortOrderEnum,
  VACANCY_PAGE_SIZES
} from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';

/**
 * Statuses the list shows by default — the applications still under way
 *
 * @type {readonly ApplicationStatusEnum[]}
 */
export const ACTIVE_APPLICATION_STATUSES: readonly ApplicationStatusEnum[] = [
  ApplicationStatusEnum.APPLIED,
  ApplicationStatusEnum.RESPONDED,
  ApplicationStatusEnum.INTERVIEW,
  ApplicationStatusEnum.OFFER
];

/**
 * Periods the list offers, in days
 *
 * @type {readonly number[]}
 */
export const APPLICATION_PERIODS: readonly number[] = [7, 30, 90];

/**
 * Values of the channel filter: the channels and «not told»
 *
 * @type {readonly string[]}
 */
export const APPLICATION_CHANNEL_FILTERS: readonly string[] = [...Object.values(ApplicationChannelEnum), APPLICATION_NO_CHANNEL];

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
 * A repeated value of the query read as a list of known values: missing — the default; present — its known values, so
 * an empty value (`status=`) means any
 *
 * @param {readonly string[]} known
 * @param {readonly string[]} fallback
 *
 * @returns {z.ZodType<string[]>}
 */
function listOf(known: readonly string[], fallback: readonly string[]) {
  return z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform(value => (value === undefined ? [...fallback] : [value].flat().filter(entry => known.includes(entry))))
    .catch([...fallback]);
}

/**
 * Filters, order and page of the list of applications as the address carries them. By default the applications under
 * way in the default countries, the latest change first; a wrong value falls back to its default
 */
export const applicationSearchSchema = z
  .object({
    q: text,
    status: listOf(Object.values(ApplicationStatusEnum), ACTIVE_APPLICATION_STATUSES).transform(value => value as ApplicationStatusEnum[]),
    channel: listOf(APPLICATION_CHANNEL_FILTERS, []),
    country: z
      .union([z.string(), z.array(z.string())])
      .optional()
      .transform(value =>
        value === undefined
          ? [...DEFAULT_COUNTRIES]
          : [value]
              .flat()
              .map(entry => entry.trim().toUpperCase())
              .filter(entry => /^[A-Z]{2}$/.test(entry))
      )
      .catch([...DEFAULT_COUNTRIES]),
    since_days: z.coerce
      .number()
      .int()
      .refine(days => APPLICATION_PERIODS.includes(days))
      .optional()
      .catch(undefined),
    sort: z.enum(ApplicationSortEnum).default(ApplicationSortEnum.STATUS_AT).catch(ApplicationSortEnum.STATUS_AT),
    order: z.enum(SortOrderEnum).default(SortOrderEnum.DESC).catch(SortOrderEnum.DESC),
    page: z.coerce.number().int().positive().default(1).catch(1),
    page_size: z.coerce
      .number()
      .int()
      .refine(size => VACANCY_PAGE_SIZES.includes(size))
      .default(DEFAULT_VACANCY_PAGE_SIZE)
      .catch(DEFAULT_VACANCY_PAGE_SIZE)
  })
  .transform(({ since_days, page_size, ...search }) => ({ ...search, sinceDays: since_days, pageSize: page_size }));

/**
 * Filters, order and page of the list of applications
 */
export type ApplicationSearchType = z.output<typeof applicationSearchSchema>;
