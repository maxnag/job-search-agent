import { z } from 'zod';

import type { ISourceUpdateAnswer } from '@job-agent/shared';

/**
 * Answer of `PATCH /api/sources/:id`
 */
export const sourceUpdateAnswerSchema = z
  .object({ source_id: z.number().int(), is_active: z.boolean() })
  .transform(answer => ({ sourceId: answer.source_id, isActive: answer.is_active })) satisfies z.ZodType<unknown, ISourceUpdateAnswer>;

/**
 * Validated answer of `PATCH /api/sources/:id`
 */
export type SourceUpdateAnswerType = z.infer<typeof sourceUpdateAnswerSchema>;
