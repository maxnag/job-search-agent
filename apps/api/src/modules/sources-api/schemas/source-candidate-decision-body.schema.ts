import { z } from 'zod';

import { SourceCandidateDecisionEnum } from '@job-agent/shared';

/**
 * Body of `POST /api/sources/candidates/:id/decision`: make the board a source, or never offer it again
 */
export const sourceCandidateDecisionBodySchema = z.object({
  decision: z.enum(SourceCandidateDecisionEnum)
});

/**
 * Parsed body of `POST /api/sources/candidates/:id/decision`
 */
export type SourceCandidateDecisionBodyType = z.output<typeof sourceCandidateDecisionBodySchema>;
