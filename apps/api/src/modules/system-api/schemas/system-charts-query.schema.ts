import { z } from 'zod';

import { SYSTEM_CHART_DEFAULT_PERIOD, SystemChartPeriodEnum } from '@job-agent/shared';

/**
 * Query of `GET /api/system/charts`: the span of the charts
 */
export const systemChartsQuerySchema = z.object({
  period: z.enum(SystemChartPeriodEnum).default(SYSTEM_CHART_DEFAULT_PERIOD)
});

/**
 * Parsed query of `GET /api/system/charts`
 */
export type SystemChartsQueryType = z.output<typeof systemChartsQuerySchema>;
