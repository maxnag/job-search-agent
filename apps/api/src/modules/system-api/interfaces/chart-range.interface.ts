/**
 * Evenly spaced moments of a chart, in seconds — the unit of Prometheus
 */
export interface IChartRange {
  /**
   * First moment
   *
   * @var {number}
   */
  readonly start: number;

  /**
   * Last moment
   *
   * @var {number}
   */
  readonly end: number;

  /**
   * Distance between two moments
   *
   * @var {number}
   */
  readonly step: number;
}
