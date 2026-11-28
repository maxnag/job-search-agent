import { z } from 'zod';

import {
  DEFAULT_VACANCY_PAGE_SIZE,
  SeniorityLevelEnum,
  SortOrderEnum,
  VACANCY_PAGE_SIZES,
  VacancyLastActionEnum,
  VacancyMatchVerdictEnum,
  VacancySortEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

import { queryList } from '../../../common/helpers/query-list.helper.js';

/**
 * Query of `GET /api/vacancies`: the filter of the list, its order and its page
 */
export const vacancyListQuerySchema = z.object({
  stage: queryList(z.enum(VacancyStageEnum)),
  verdict: queryList(z.enum(VacancyMatchVerdictEnum)),
  sourceId: queryList(z.coerce.number().int().positive()),
  reason: z.string().trim().min(1).optional(),
  country: queryList(z.string().trim().length(2)),
  city: z.string().trim().min(1).optional(),
  workMode: z.enum(WorkModeEnum).optional(),
  level: queryList(z.enum(SeniorityLevelEnum)),
  company: z.string().trim().min(1).optional(),
  companyKey: z.string().trim().min(1).max(200).optional(),
  q: z.string().trim().min(1).optional(),
  lastAction: queryList(z.enum(VacancyLastActionEnum)),
  sinceDays: z.coerce.number().int().positive().optional(),
  closed: z.stringbool().optional(),
  sort: z.enum(VacancySortEnum).default(VacancySortEnum.FIRST_SEEN_AT),
  order: z.enum(SortOrderEnum).default(SortOrderEnum.DESC),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce
    .number()
    .int()
    .refine(size => VACANCY_PAGE_SIZES.includes(size))
    .default(DEFAULT_VACANCY_PAGE_SIZE)
});

/**
 * Parsed query of `GET /api/vacancies`
 */
export type VacancyListQueryType = z.output<typeof vacancyListQuerySchema>;
