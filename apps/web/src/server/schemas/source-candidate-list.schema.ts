import { z } from 'zod';

import { ATSKindEnum, type ISourceCandidateItem, SourceCandidateStatusEnum } from '@job-agent/shared';

/**
 * Answer of `GET /api/sources/candidates`
 */
export const sourceCandidateListSchema = z.array(
  z.object({
    sourceCandidateId: z.number().int(),
    atsKind: z.enum(ATSKindEnum),
    board: z.string(),
    boardURL: z.string(),
    company: z.string(),
    status: z.enum(SourceCandidateStatusEnum),
    positions: z.number().int().nonnegative(),
    matching: z.number().int().nonnegative(),
    unknown: z.number().int().nonnegative(),
    examples: z.array(z.string()),
    checkedAt: z.string(),
    notifiedAt: z.string().nullable(),
    source: z.object({ sourceId: z.number().int(), name: z.string() }).nullable()
  }) satisfies z.ZodType<ISourceCandidateItem>
);

/**
 * Validated answer of `GET /api/sources/candidates`
 */
export type SourceCandidateListType = z.infer<typeof sourceCandidateListSchema>;
