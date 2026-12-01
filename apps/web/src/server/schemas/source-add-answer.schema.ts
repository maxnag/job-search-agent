import { z } from 'zod';

import { ATSKindEnum, type ISourceAddAnswer, SourceFetchModeEnum } from '@job-agent/shared';

/**
 * Answer of `POST /api/sources`
 */
export const sourceAddAnswerSchema = z
  .object({
    created: z.boolean(),
    scan_queued: z.boolean(),
    source: z
      .object({ source_id: z.number().int(), name: z.string(), url: z.string(), fetch_mode: z.enum(SourceFetchModeEnum) })
      .transform(({ source_id, fetch_mode, ...source }) => ({ ...source, sourceId: source_id, fetchMode: fetch_mode })),
    board: z.object({ kind: z.enum(ATSKindEnum), board: z.string() }).nullable(),
    positions: z.number().int().nullable(),
    passing: z.number().int().nullable(),
    located: z.number().int().nullable()
  })
  .transform(({ scan_queued, ...answer }) => ({ ...answer, scanQueued: scan_queued })) satisfies z.ZodType<unknown, ISourceAddAnswer>;

/**
 * Validated answer of `POST /api/sources`
 */
export type SourceAddAnswerType = z.infer<typeof sourceAddAnswerSchema>;
