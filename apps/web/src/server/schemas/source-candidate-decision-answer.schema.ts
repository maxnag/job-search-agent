import { z } from 'zod';

import { type ISourceCandidateDecisionAnswer, SourceCandidateStatusEnum } from '@job-agent/shared';

/**
 * Answer of `POST /api/sources/candidates/:id/decision`
 */
export const sourceCandidateDecisionAnswerSchema = z.object({
  status: z.enum(SourceCandidateStatusEnum),
  sourceId: z.number().int().nullable()
}) satisfies z.ZodType<ISourceCandidateDecisionAnswer>;

/**
 * Validated answer of `POST /api/sources/candidates/:id/decision`
 */
export type SourceCandidateDecisionAnswerType = z.infer<typeof sourceCandidateDecisionAnswerSchema>;
