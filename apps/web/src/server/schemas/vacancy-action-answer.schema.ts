import { z } from 'zod';

import { type IVacancyActionAnswer, VacancyActionKindEnum } from '@job-agent/shared';

/**
 * Answer of `POST /api/vacancies/:id/actions`
 */
export const vacancyActionAnswerSchema = z
  .object({
    kind: z.enum(VacancyActionKindEnum),
    recorded: z.boolean(),
    application_id: z.number().int().nullable()
  })
  .transform(({ application_id, ...answer }) => ({ ...answer, applicationId: application_id })) satisfies z.ZodType<
  unknown,
  IVacancyActionAnswer
>;

/**
 * Validated answer of `POST /api/vacancies/:id/actions`
 */
export type VacancyActionAnswerType = z.infer<typeof vacancyActionAnswerSchema>;
