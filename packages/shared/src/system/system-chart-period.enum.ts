/**
 * The span of the charts of the page "System", up to now
 */
export enum SystemChartPeriodEnum {
  HOUR = '1h',
  SIX_HOURS = '6h',
  DAY = '24h',
  WEEK = '7d'
}

/**
 * The span of the charts when the address names none
 *
 * @type {SystemChartPeriodEnum}
 */
export const SYSTEM_CHART_DEFAULT_PERIOD: SystemChartPeriodEnum = SystemChartPeriodEnum.SIX_HOURS;
