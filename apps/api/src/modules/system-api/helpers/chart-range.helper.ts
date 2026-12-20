import { SystemChartPeriodEnum } from '@job-agent/shared';

import type { IChartRange } from '../interfaces/chart-range.interface.js';

/**
 * Length of each period and the distance between its points, in seconds: from 120 to 180 points a chart
 *
 * @type {Readonly<Record<SystemChartPeriodEnum, { length: number, step: number }>>}
 */
const PERIODS: Readonly<Record<SystemChartPeriodEnum, { readonly length: number; readonly step: number }>> = {
  [SystemChartPeriodEnum.HOUR]: { length: 3600, step: 30 },
  [SystemChartPeriodEnum.SIX_HOURS]: { length: 21_600, step: 120 },
  [SystemChartPeriodEnum.DAY]: { length: 86_400, step: 600 },
  [SystemChartPeriodEnum.WEEK]: { length: 604_800, step: 3600 }
};

/**
 * Milliseconds in a second — the unit of time in Prometheus
 *
 * @type {number}
 */
const SECOND_MS = 1000;

/**
 * The moments of a period up to now, on whole steps: a refreshed chart keeps its points and adds new ones
 *
 * @param {SystemChartPeriodEnum} period
 * @param {Date} now
 *
 * @returns {IChartRange}
 */
export function chartRange(period: SystemChartPeriodEnum, now: Date): IChartRange {
  const { length, step } = PERIODS[period];
  const end = Math.floor(now.getTime() / SECOND_MS / step) * step;

  return { start: end - length, end, step };
}

/**
 * Every moment of a range
 *
 * @param {IChartRange} range
 *
 * @returns {number[]}
 */
export function chartMoments({ start, end, step }: IChartRange): number[] {
  return Array.from({ length: (end - start) / step + 1 }, (_, index) => start + index * step);
}
