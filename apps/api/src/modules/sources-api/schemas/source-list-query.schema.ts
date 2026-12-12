import { z } from 'zod';

import { SortOrderEnum, SourceFetchModeEnum, SourceSortEnum, SourceStatusEnum } from '@job-agent/shared';

import { countryFilterValue } from '../../../common/helpers/country-filter.helper.js';
import { queryList } from '../../../common/helpers/query-list.helper.js';

/**
 * Query of `GET /api/sources`
 */
export const sourceListQuerySchema = z
  .object({
    status: z.enum(SourceStatusEnum).optional(),
    fetch_mode: z.enum(SourceFetchModeEnum).optional(),
    active: z.stringbool().optional(),
    country: queryList(countryFilterValue()),
    sort: z.enum(SourceSortEnum).default(SourceSortEnum.ID),
    order: z.enum(SortOrderEnum).default(SortOrderEnum.DESC)
  })
  .transform(({ fetch_mode, ...query }) => ({ ...query, fetchMode: fetch_mode }));

/**
 * Parsed query of `GET /api/sources`
 */
export type SourceListQueryType = z.output<typeof sourceListQuerySchema>;
