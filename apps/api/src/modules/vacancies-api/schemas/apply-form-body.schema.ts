import { z } from 'zod';

/**
 * Body of `POST /api/vacancies/:id/apply-form`: the profile whose current resume fills the form
 */
export const applyFormBodySchema = z
  .object({
    profile_id: z.number().int().positive()
  })
  .transform(body => ({ profileId: body.profile_id }));

/**
 * Parsed body of `POST /api/vacancies/:id/apply-form`
 */
export type ApplyFormBodyType = z.output<typeof applyFormBodySchema>;
