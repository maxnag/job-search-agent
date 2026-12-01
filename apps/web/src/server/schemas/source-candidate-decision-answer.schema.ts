import { z } from 'zod';

import { type ISourceCandidateDecisionAnswer, SourceCandidateStatusEnum } from '@job-agent/shared';

/**
 * Answer of `POST /api/sources/candidates/:id/decision`
 */
export const sourceCandidateDecisionAnswerSchema = z
  .object({
    status: z.enum(SourceCandidateStatusEnum),
    source_id: z.number().int().nullable()
  })
  .transform(answer => ({ status: answer.status, sourceId: answer.source_id })) satisfies z.ZodType<
  unknown,
  ISourceCandidateDecisionAnswer
>;

/**
 * Validated answer of `POST /api/sources/candidates/:id/decision`
 */
export type SourceCandidateDecisionAnswerType = z.infer<typeof sourceCandidateDecisionAnswerSchema>;
