import { z } from 'zod';

import { APPLICATION_NO_CHANNEL, ApplicationChannelEnum, ApplicationSortEnum, ApplicationStatusEnum } from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';
import { countryCode, enumOr, listOf, pageNumber, pageSize, searchText, sortOrder } from '@/search/search-fields.schema';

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
 * Filters, order and page of the list of applications as the address carries them. By default, the applications under
 * way in the default countries, not opened by the owner since their latest reply, the latest change first; a wrong value
 * falls back to its default
 */
export const applicationSearchSchema = z
  .object({
    q: searchText(),
    status: listOf(z.enum(ApplicationStatusEnum), ACTIVE_APPLICATION_STATUSES),
    channel: listOf(
      z.string().refine(value => APPLICATION_CHANNEL_FILTERS.includes(value)),
      []
    ),
    country: listOf(countryCode(), DEFAULT_COUNTRIES),
    since_days: z.coerce
      .number()
      .int()
      .refine(days => APPLICATION_PERIODS.includes(days))
      .optional()
      .catch(undefined),
    viewed: z
      .enum(['true', 'false'])
      .optional()
      .transform(value => value === 'true')
      .catch(false),
    sort: enumOr(ApplicationSortEnum, ApplicationSortEnum.STATUS_AT),
    order: sortOrder(),
    page: pageNumber(),
    page_size: pageSize()
  })
  .transform(({ since_days, page_size, ...search }) => ({ ...search, sinceDays: since_days, pageSize: page_size }));

/**
 * Filters, order and page of the list of applications
 */
export type ApplicationSearchType = z.output<typeof applicationSearchSchema>;
