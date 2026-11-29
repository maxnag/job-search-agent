import { z } from 'zod';

import { ApplicationChannelEnum, ApplicationStatusEnum, type IApplicationListPage, VacancyStageEnum } from '@job-agent/shared';

/**
 * Answer of `GET /api/applications` — one page of the list
 */
export const applicationListSchema = z.object({
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  applications: z.array(
    z.object({
      applicationId: z.number().int(),
      vacancyId: z.number().int(),
      title: z.string(),
      company: z.string(),
      companyKey: z.string(),
      country: z.string().nullable(),
      stage: z.enum(VacancyStageEnum),
      status: z.enum(ApplicationStatusEnum),
      channel: z.enum(ApplicationChannelEnum).nullable(),
      appliedAt: z.string(),
      statusAt: z.string()
    })
  )
}) satisfies z.ZodType<IApplicationListPage>;

/**
 * Validated answer of `GET /api/applications`
 */
export type ApplicationListType = z.infer<typeof applicationListSchema>;
