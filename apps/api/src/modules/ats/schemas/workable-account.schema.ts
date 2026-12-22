import { z } from 'zod';

/**
 * The published jobs of a Workable account; each row is checked on its own, so one odd row does not fail the board
 */
export const workableAccountSchema = z.object({ name: z.string().nullish(), jobs: z.array(z.unknown()) });
