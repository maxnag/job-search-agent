import { z } from 'zod';

/**
 * The part of a Brave Search error answer that tells the limit hit: `error.code`
 */
export const braveErrorSchema = z.object({
  error: z.object({ code: z.string() })
});
