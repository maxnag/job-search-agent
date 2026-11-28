import { z } from 'zod';

import { ATSKindEnum, type ISourceAddAnswer, SourceFetchModeEnum } from '@job-agent/shared';

/**
 * Answer of `POST /api/sources`
 */
export const sourceAddAnswerSchema = z.object({
  created: z.boolean(),
  scanQueued: z.boolean(),
  source: z.object({ sourceId: z.number().int(), name: z.string(), url: z.string(), fetchMode: z.enum(SourceFetchModeEnum) }),
  board: z.object({ kind: z.enum(ATSKindEnum), board: z.string() }).nullable(),
  positions: z.number().int().nullable(),
  passing: z.number().int().nullable(),
  located: z.number().int().nullable()
}) satisfies z.ZodType<ISourceAddAnswer>;

/**
 * Validated answer of `POST /api/sources`
 */
export type SourceAddAnswerType = z.infer<typeof sourceAddAnswerSchema>;
