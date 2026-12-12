import { z } from 'zod';

import {
  APPLICATION_NO_CHANNEL,
  ApplicationChannelEnum,
  ApplicationSortEnum,
  ApplicationStatusEnum,
  DEFAULT_LIST_PAGE_SIZE,
  LIST_PAGE_SIZES,
  SortOrderEnum
} from '@job-agent/shared';

import { countryFilterValue } from '../../../common/helpers/country-filter.helper.js';
import { queryList } from '../../../common/helpers/query-list.helper.js';

/**
 * Query of `GET /api/applications`: the filter of the list, its order and its page. `channel=none` selects the
 * applications whose channel is not told; `viewed=false` leaves out the ones the owner opened, no `viewed` takes both
 */
export const applicationListQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(200).optional(),
    status: queryList(z.enum(ApplicationStatusEnum)),
    channel: queryList(z.union([z.enum(ApplicationChannelEnum), z.literal(APPLICATION_NO_CHANNEL)])),
    country: queryList(countryFilterValue()),
    since_days: z.coerce.number().int().positive().optional(),
    viewed: z.stringbool().optional(),
    sort: z.enum(ApplicationSortEnum).default(ApplicationSortEnum.STATUS_AT),
    order: z.enum(SortOrderEnum).default(SortOrderEnum.DESC),
    page: z.coerce.number().int().positive().default(1),
    page_size: z.coerce
      .number()
      .int()
      .refine(size => LIST_PAGE_SIZES.includes(size))
      .default(DEFAULT_LIST_PAGE_SIZE)
  })
  .transform(({ since_days, page_size, ...query }) => ({ ...query, sinceDays: since_days, pageSize: page_size }));

/**
 * Parsed query of `GET /api/applications`
 */
export type ApplicationListQueryType = z.output<typeof applicationListQuerySchema>;
