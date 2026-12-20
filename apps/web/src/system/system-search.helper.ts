import { SYSTEM_CHART_DEFAULT_PERIOD, SystemChartPeriodEnum } from '@job-agent/shared';

import type { SearchParamsType } from '@/search/search-params.type';

/**
 * The period of the charts the address of the page names; an unknown one is the default
 *
 * @param {SearchParamsType} query
 *
 * @returns {SystemChartPeriodEnum}
 */
export function parseChartPeriod(query: SearchParamsType): SystemChartPeriodEnum {
  const value = [query.period].flat()[0];

  return Object.values(SystemChartPeriodEnum).find(period => period === value) ?? SYSTEM_CHART_DEFAULT_PERIOD;
}

/**
 * The query of the address for a period of the charts — empty for the default one
 *
 * @param {SystemChartPeriodEnum} period
 *
 * @returns {string}
 */
export function toChartPeriodQuery(period: SystemChartPeriodEnum): string {
  return period === SYSTEM_CHART_DEFAULT_PERIOD ? '' : new URLSearchParams({ period }).toString();
}
