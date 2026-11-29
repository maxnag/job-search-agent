import { z } from 'zod';

import { ATSKindEnum, ApplyFormFieldEnum, type IApplyFormAnswer } from '@job-agent/shared';

/**
 * Answer of `POST /api/vacancies/:id/apply-form` — what was filled in the form left open on the owner's machine
 */
export const applyFormAnswerSchema = z.object({
  ats: z.enum(ATSKindEnum),
  filled: z.array(z.enum(ApplyFormFieldEnum)),
  missing: z.array(z.enum(ApplyFormFieldEnum))
}) satisfies z.ZodType<IApplyFormAnswer>;

/**
 * Validated answer of `POST /api/vacancies/:id/apply-form`
 */
export type ApplyFormAnswerType = z.infer<typeof applyFormAnswerSchema>;
