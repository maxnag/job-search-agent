import { z } from 'zod';

/**
 * Body of `PATCH /api/sources/:id`: the owner's switch
 */
export const sourceUpdateBodySchema = z.object({ is_active: z.boolean() }).transform(body => ({ isActive: body.is_active }));

/**
 * Parsed body of `PATCH /api/sources/:id`
 */
export type SourceUpdateBodyType = z.output<typeof sourceUpdateBodySchema>;
