import { z } from 'zod';

import { SortOrderEnum, SourceFetchModeEnum, SourceSortEnum, SourceStatusEnum } from '@job-agent/shared';

import { queryList } from '../../../common/helpers/query-list.helper.js';

/**
 * Query of `GET /api/sources`
 */
export const sourceListQuerySchema = z
  .object({
    status: z.enum(SourceStatusEnum).optional(),
    fetch_mode: z.enum(SourceFetchModeEnum).optional(),
    active: z.stringbool().optional(),
    country: queryList(z.string().trim().length(2)),
    sort: z.enum(SourceSortEnum).default(SourceSortEnum.NAME),
    order: z.enum(SortOrderEnum).default(SortOrderEnum.ASC)
  })
  .transform(({ fetch_mode, ...query }) => ({ ...query, fetchMode: fetch_mode }));

/**
 * Parsed query of `GET /api/sources`
 */
export type SourceListQueryType = z.output<typeof sourceListQuerySchema>;
