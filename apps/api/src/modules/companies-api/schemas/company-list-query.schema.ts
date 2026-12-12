import { z } from 'zod';

import { CompanySortEnum, DEFAULT_LIST_PAGE_SIZE, LIST_PAGE_SIZES, SortOrderEnum } from '@job-agent/shared';

import { countryFilterValue } from '../../../common/helpers/country-filter.helper.js';
import { queryList } from '../../../common/helpers/query-list.helper.js';

/**
 * Query of `GET /api/companies`: the filter of the list, its order and its page
 */
export const companyListQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(200).optional(),
    country: queryList(countryFilterValue()),
    matched: z.stringbool().optional(),
    closed: z.stringbool().optional(),
    sort: z.enum(CompanySortEnum).default(CompanySortEnum.MATCHED),
    order: z.enum(SortOrderEnum).default(SortOrderEnum.DESC),
    page: z.coerce.number().int().positive().default(1),
    page_size: z.coerce
      .number()
      .int()
      .refine(size => LIST_PAGE_SIZES.includes(size))
      .default(DEFAULT_LIST_PAGE_SIZE)
  })
  .transform(({ page_size, ...query }) => ({ ...query, pageSize: page_size }));

/**
 * Parsed query of `GET /api/companies`
 */
export type CompanyListQueryType = z.output<typeof companyListQuerySchema>;
