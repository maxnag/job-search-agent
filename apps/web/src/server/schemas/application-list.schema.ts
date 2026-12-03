import { z } from 'zod';

import { ApplicationChannelEnum, ApplicationStatusEnum, type IApplicationListPage, VacancyStageEnum } from '@job-agent/shared';

/**
 * Answer of `GET /api/applications` — one page of the list
 */
export const applicationListSchema = z
  .object({
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    page_size: z.number().int().positive(),
    applications: z.array(
      z
        .object({
          application_id: z.number().int(),
          vacancy_id: z.number().int(),
          title: z.string(),
          company: z.string(),
          company_key: z.string(),
          country: z.string().nullable(),
          stage: z.enum(VacancyStageEnum),
          status: z.enum(ApplicationStatusEnum),
          channel: z.enum(ApplicationChannelEnum).nullable(),
          applied_at: z.string(),
          status_at: z.string(),
          is_viewed: z.boolean()
        })
        .transform(({ application_id, vacancy_id, company_key, applied_at, status_at, is_viewed, ...application }) => ({
          ...application,
          applicationId: application_id,
          vacancyId: vacancy_id,
          companyKey: company_key,
          appliedAt: applied_at,
          statusAt: status_at,
          isViewed: is_viewed
        }))
    )
  })
  .transform(({ page_size, ...list }) => ({ ...list, pageSize: page_size })) satisfies z.ZodType<unknown, IApplicationListPage>;

/**
 * Validated answer of `GET /api/applications`
 */
export type ApplicationListType = z.infer<typeof applicationListSchema>;
