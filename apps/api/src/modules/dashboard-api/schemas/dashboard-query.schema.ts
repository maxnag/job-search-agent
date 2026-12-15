import { z } from 'zod';

import { DASHBOARD_DEFAULT_PERIOD, DASHBOARD_PERIODS } from '@job-agent/shared';

import { countryFilterValue } from '../../../common/helpers/country-filter.helper.js';
import { queryList } from '../../../common/helpers/query-list.helper.js';

/**
 * Query of `GET /api/dashboard`: the period in days, today counted, and the countries of the vacancies — none means
 * every country
 */
export const dashboardQuerySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .refine(days => DASHBOARD_PERIODS.includes(days))
    .default(DASHBOARD_DEFAULT_PERIOD),
  country: queryList(countryFilterValue())
});

/**
 * Parsed query of `GET /api/dashboard`
 */
export type DashboardQueryType = z.output<typeof dashboardQuerySchema>;
