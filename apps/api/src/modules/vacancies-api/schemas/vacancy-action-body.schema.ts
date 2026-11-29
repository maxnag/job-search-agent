import { z } from 'zod';

import { ApplicationChannelEnum, VacancyActionKindEnum } from '@job-agent/shared';

/**
 * Body of `POST /api/vacancies/:id/actions`: the choice, and for `applied` how the application was sent and which
 * profile went with it
 */
export const vacancyActionBodySchema = z
  .object({
    kind: z.enum(VacancyActionKindEnum),
    channel: z.enum(ApplicationChannelEnum).optional(),
    profileId: z.number().int().positive().optional()
  })
  .refine(body => body.kind === VacancyActionKindEnum.APPLIED || (body.channel === undefined && body.profileId === undefined), {
    message: 'channel and profileId go only with applied',
    path: ['kind']
  });

/**
 * Parsed body of `POST /api/vacancies/:id/actions`
 */
export type VacancyActionBodyType = z.output<typeof vacancyActionBodySchema>;
