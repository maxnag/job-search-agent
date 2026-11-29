import { z } from 'zod';

/**
 * Body of `POST /api/vacancies/:id/apply-form`: the profile whose current resume fills the form
 */
export const applyFormBodySchema = z.object({
  profileId: z.number().int().positive()
});

/**
 * Parsed body of `POST /api/vacancies/:id/apply-form`
 */
export type ApplyFormBodyType = z.output<typeof applyFormBodySchema>;
