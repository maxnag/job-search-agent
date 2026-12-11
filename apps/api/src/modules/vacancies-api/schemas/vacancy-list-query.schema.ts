import { z } from 'zod';

import {
  DEFAULT_LIST_PAGE_SIZE,
  LIST_PAGE_SIZES,
  SeniorityLevelEnum,
  SortOrderEnum,
  VacancyLastActionEnum,
  VacancyMatchVerdictEnum,
  VacancySortEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

import { countryFilterValue } from '../../../common/helpers/country-filter.helper.js';
import { queryList } from '../../../common/helpers/query-list.helper.js';

/**
 * Query of `GET /api/vacancies`: the filter of the list, its order and its page
 */
export const vacancyListQuerySchema = z
  .object({
    stage: queryList(z.enum(VacancyStageEnum)),
    verdict: queryList(z.enum(VacancyMatchVerdictEnum)),
    source_id: queryList(z.coerce.number().int().positive()),
    country: queryList(countryFilterValue()),
    city: z.string().trim().min(1).optional(),
    work_mode: z.enum(WorkModeEnum).optional(),
    level: queryList(z.enum(SeniorityLevelEnum)),
    company: z.string().trim().min(1).optional(),
    company_key: z.string().trim().min(1).max(200).optional(),
    q: z.string().trim().min(1).optional(),
    last_action: queryList(z.enum(VacancyLastActionEnum)),
    since_days: z.coerce.number().int().positive().optional(),
    closed: z.stringbool().optional(),
    viewed: z.stringbool().optional(),
    sort: z.enum(VacancySortEnum).default(VacancySortEnum.FIRST_SEEN_AT),
    order: z.enum(SortOrderEnum).default(SortOrderEnum.DESC),
    page: z.coerce.number().int().positive().default(1),
    page_size: z.coerce
      .number()
      .int()
      .refine(size => LIST_PAGE_SIZES.includes(size))
      .default(DEFAULT_LIST_PAGE_SIZE)
  })
  .transform(({ source_id, work_mode, company_key, last_action, since_days, page_size, ...query }) => ({
    ...query,
    sourceId: source_id,
    workMode: work_mode,
    companyKey: company_key,
    lastAction: last_action,
    sinceDays: since_days,
    pageSize: page_size
  }));

/**
 * Parsed query of `GET /api/vacancies`
 */
export type VacancyListQueryType = z.output<typeof vacancyListQuerySchema>;
