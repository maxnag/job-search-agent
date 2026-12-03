import { z } from 'zod';

import { SortOrderEnum, SourceCandidateSortEnum, SourceCandidateStatusEnum } from '@job-agent/shared';

/**
 * Query of `GET /api/sources/candidates`
 */
export const sourceCandidateListQuerySchema = z.object({
  status: z.enum(SourceCandidateStatusEnum).optional(),
  sort: z.enum(SourceCandidateSortEnum).default(SourceCandidateSortEnum.CHECKED_AT),
  order: z.enum(SortOrderEnum).default(SortOrderEnum.DESC)
});

/**
 * Parsed query of `GET /api/sources/candidates`
 */
export type SourceCandidateListQueryType = z.output<typeof sourceCandidateListQuerySchema>;
