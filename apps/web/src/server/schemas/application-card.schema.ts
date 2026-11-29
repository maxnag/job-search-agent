import { z } from 'zod';

import { ApplicationChannelEnum, ApplicationStatusEnum, type IApplicationCard, VacancyStageEnum } from '@job-agent/shared';

/**
 * Answer of `GET /api/applications/:id` and of the writes to an application — the application with its history
 */
export const applicationCardSchema = z.object({
  applicationId: z.number().int(),
  status: z.enum(ApplicationStatusEnum),
  channel: z.enum(ApplicationChannelEnum).nullable(),
  appliedAt: z.string(),
  statusAt: z.string(),
  vacancy: z.object({
    vacancyId: z.number().int(),
    title: z.string(),
    company: z.string(),
    companyKey: z.string(),
    city: z.string().nullable(),
    country: z.string().nullable(),
    stage: z.enum(VacancyStageEnum),
    applyURL: z.string()
  }),
  resume: z
    .object({
      resumeId: z.number().int(),
      profile: z.string(),
      fileName: z.string()
    })
    .nullable(),
  events: z.array(
    z.object({
      applicationEventId: z.number().int(),
      status: z.enum(ApplicationStatusEnum),
      at: z.string(),
      note: z.string().nullable()
    })
  )
}) satisfies z.ZodType<IApplicationCard>;

/**
 * Validated application with its history
 */
export type ApplicationCardType = z.infer<typeof applicationCardSchema>;
