import { z } from 'zod';

import {
  type IVacancyListPage,
  SeniorityLevelEnum,
  VacancyActionKindEnum,
  VacancyMatchVerdictEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

/**
 * Answer of `GET /api/vacancies` — one page of the list
 */
export const vacancyListSchema = z
  .object({
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    page_size: z.number().int().positive(),
    vacancies: z.array(
      z
        .object({
          vacancy_id: z.number().int(),
          title: z.string(),
          company: z.string(),
          company_key: z.string(),
          city: z.string().nullable(),
          country: z.string().nullable(),
          work_mode: z.enum(WorkModeEnum).nullable(),
          level: z.enum(SeniorityLevelEnum).nullable(),
          stage: z.enum(VacancyStageEnum),
          skip_reason: z.string().nullable(),
          source: z.string(),
          first_seen_at: z.string(),
          last_action: z.enum(VacancyActionKindEnum).nullable(),
          is_viewed: z.boolean(),
          verdicts: z.array(z.object({ profile: z.string(), verdict: z.enum(VacancyMatchVerdictEnum), findings: z.array(z.string()) }))
        })
        .transform(({ vacancy_id, company_key, work_mode, skip_reason, first_seen_at, last_action, is_viewed, ...vacancy }) => ({
          ...vacancy,
          vacancyId: vacancy_id,
          companyKey: company_key,
          workMode: work_mode,
          skipReason: skip_reason,
          firstSeenAt: first_seen_at,
          lastAction: last_action,
          isViewed: is_viewed
        }))
    )
  })
  .transform(({ page_size, ...list }) => ({ ...list, pageSize: page_size })) satisfies z.ZodType<unknown, IVacancyListPage>;

/**
 * Validated answer of `GET /api/vacancies`
 */
export type VacancyListType = z.infer<typeof vacancyListSchema>;
