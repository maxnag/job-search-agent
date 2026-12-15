import { DASHBOARD_DEFAULT_PERIOD, DASHBOARD_PERIODS } from '@job-agent/shared';

import type { SearchParamsType } from '@/search/search-params.type';

/**
 * The period the address of the home page names, in days; an unknown one is the default
 *
 * @param {SearchParamsType} query
 *
 * @returns {number}
 */
export function parseDashboardDays(query: SearchParamsType): number {
  const value = [query.days].flat()[0];
  const days = value === undefined ? Number.NaN : +value;

  return DASHBOARD_PERIODS.includes(days) ? days : DASHBOARD_DEFAULT_PERIOD;
}

/**
 * The query of the address of the home page for a period — empty for the default one
 *
 * @param {number} days
 *
 * @returns {string}
 */
export function toDashboardQuery(days: number): string {
  return days === DASHBOARD_DEFAULT_PERIOD ? '' : new URLSearchParams({ days: String(days) }).toString();
}
