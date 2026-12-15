import type { DashboardBucketEnum } from '@job-agent/shared';

/**
 * A span of time the home page counts in: moments for the timestamps, local days for the dates of the application
 * events, which carry no time
 */
export interface IDashboardRange {
  /**
   * First moment, included
   *
   * @var {Date}
   */
  readonly from: Date;

  /**
   * Last moment, excluded
   *
   * @var {Date}
   */
  readonly to: Date;

  /**
   * First local day, `YYYY-MM-DD`, included
   *
   * @var {string}
   */
  readonly fromDay: string;

  /**
   * Local day after the last one, `YYYY-MM-DD`, excluded
   *
   * @var {string}
   */
  readonly untilDay: string;
}

/**
 * The period of the home page — the last days as 24 hours each up to now — and the period of as many days before it
 */
export interface IDashboardPeriod {
  /**
   * The period
   *
   * @var {IDashboardRange}
   */
  readonly current: IDashboardRange;

  /**
   * The period before it
   *
   * @var {IDashboardRange}
   */
  readonly previous: IDashboardRange;

  /**
   * Step of the activity
   *
   * @var {DashboardBucketEnum}
   */
  readonly bucket: DashboardBucketEnum;

  /**
   * Starts of the steps of the activity, oldest first, in the format of `IDashboardActivityPoint.at`
   *
   * @var {string[]}
   */
  readonly steps: string[];
}
