import { z } from 'zod';

import { ATSKindEnum, type ISourceCandidateItem, SourceCandidateStatusEnum } from '@job-agent/shared';

/**
 * Answer of `GET /api/sources/candidates`
 */
export const sourceCandidateListSchema = z.array(
  z
    .object({
      source_candidate_id: z.number().int(),
      ats_kind: z.enum(ATSKindEnum),
      board: z.string(),
      board_url: z.string(),
      company: z.string(),
      status: z.enum(SourceCandidateStatusEnum),
      positions: z.number().int().nonnegative(),
      matching: z.number().int().nonnegative(),
      unknown: z.number().int().nonnegative(),
      examples: z.array(z.string()),
      checked_at: z.string(),
      notified_at: z.string().nullable(),
      is_viewed: z.boolean(),
      source: z
        .object({ source_id: z.number().int(), name: z.string() })
        .transform(source => ({ sourceId: source.source_id, name: source.name }))
        .nullable()
    })
    .transform(({ source_candidate_id, ats_kind, board_url, checked_at, notified_at, is_viewed, ...candidate }) => ({
      ...candidate,
      sourceCandidateId: source_candidate_id,
      atsKind: ats_kind,
      boardURL: board_url,
      checkedAt: checked_at,
      notifiedAt: notified_at,
      isViewed: is_viewed
    })) satisfies z.ZodType<unknown, ISourceCandidateItem>
);

/**
 * Validated answer of `GET /api/sources/candidates`
 */
export type SourceCandidateListType = z.infer<typeof sourceCandidateListSchema>;
