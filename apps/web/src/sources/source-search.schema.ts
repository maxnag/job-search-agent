import { z } from 'zod';

import {
  SourceCandidateSortEnum,
  SourceCandidateStatusEnum,
  SourceFetchModeEnum,
  SourceSortEnum,
  SourceStatusEnum
} from '@job-agent/shared';

import { enumOr, sortOrder } from '@/search/search-fields.schema';

import { DEFAULT_SOURCE_ORDER } from './source-order.constants';
import { SourceTabEnum } from './source-tab.enum';

/**
 * The tab, the filters and the orders of the section sources as the address carries them; a wrong value is no filter. Only the
 * switched-on sources and the proposed candidates unless the address says otherwise — `active=`, `candidate_status=`
 * for any
 */
export const sourceSearchSchema = z
  .object({
    tab: enumOr(SourceTabEnum, SourceTabEnum.SOURCES),
    status: z.enum(SourceStatusEnum).optional().catch(undefined),
    fetch_mode: z.enum(SourceFetchModeEnum).optional().catch(undefined),
    active: z
      .enum(['true', 'false', ''])
      .optional()
      .transform(value => {
        if (value === undefined) {
          return true;
        }

        return value === '' ? undefined : value === 'true';
      })
      .catch(true),
    candidate_status: z
      .union([z.enum(SourceCandidateStatusEnum), z.literal('')])
      .optional()
      .transform(value => (value === undefined ? SourceCandidateStatusEnum.PROPOSED : value || undefined))
      .catch(SourceCandidateStatusEnum.PROPOSED),
    sort: enumOr(SourceSortEnum, DEFAULT_SOURCE_ORDER.sort),
    order: sortOrder(DEFAULT_SOURCE_ORDER.order),
    candidate_sort: enumOr(SourceCandidateSortEnum, SourceCandidateSortEnum.CHECKED_AT),
    candidate_order: sortOrder()
  })
  .transform(({ fetch_mode, candidate_status, candidate_sort, candidate_order, ...search }) => ({
    ...search,
    fetchMode: fetch_mode,
    candidateStatus: candidate_status,
    candidateSort: candidate_sort,
    candidateOrder: candidate_order
  }));

/**
 * The tab and the filters of the section sources
 */
export type SourceSearchType = z.output<typeof sourceSearchSchema>;
