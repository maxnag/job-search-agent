import { z } from 'zod';

import { SourceCandidateStatusEnum } from '@job-agent/shared';

/**
 * Query of `GET /api/sources/candidates`
 */
export const sourceCandidateListQuerySchema = z.object({
  status: z.enum(SourceCandidateStatusEnum).optional()
});

/**
 * Parsed query of `GET /api/sources/candidates`
 */
export type SourceCandidateListQueryType = z.output<typeof sourceCandidateListQuerySchema>;
