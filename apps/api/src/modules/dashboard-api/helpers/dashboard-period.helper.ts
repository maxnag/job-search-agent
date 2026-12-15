import { DashboardBucketEnum } from '@job-agent/shared';

import { localDay } from '../../applications/helpers/local-day.helper.js';
import type { IDashboardPeriod, IDashboardRange } from '../interfaces/dashboard-period.interface.js';

/**
 * The longest period whose activity goes hour by hour; a longer one goes day by day
 *
 * @type {number}
 */
const HOURLY_PERIOD_MAX_DAYS = 3;

/**
 * One day — 24 hours
 *
 * @type {number}
 */
const DAY_MS = 86_400_000;

/**
 * Local midnight a number of days from the day of a moment
 *
 * @param {Date} moment
 * @param {number} shift Days, negative into the past
 *
 * @returns {Date}
 */
function midnight(moment: Date, shift: number): Date {
  return new Date(moment.getFullYear(), moment.getMonth(), moment.getDate() + shift);
}

/**
 * The start of an hour in the format of the activity: `YYYY-MM-DDTHH:00`, local time
 *
 * @param {Date} moment
 *
 * @returns {string}
 */
export function localHour(moment: Date): string {
  return `${localDay(moment)}T${String(moment.getHours()).padStart(2, '0')}:00`;
}

/**
 * The starts of the steps from the step of a moment up to now: every hour or every day
 *
 * @param {Date} from
 * @param {Date} now
 * @param {DashboardBucketEnum} bucket
 *
 * @returns {string[]}
 */
function stepsOf(from: Date, now: Date, bucket: DashboardBucketEnum): string[] {
  const steps: string[] = [];

  const first =
    bucket === DashboardBucketEnum.HOUR
      ? new Date(from.getFullYear(), from.getMonth(), from.getDate(), from.getHours())
      : midnight(from, 0);

  for (let step = first; step <= now;) {
    if (bucket === DashboardBucketEnum.HOUR) {
      steps.push(localHour(step));
      step = new Date(step.getFullYear(), step.getMonth(), step.getDate(), step.getHours() + 1);
    } else {
      steps.push(localDay(step));
      step = midnight(step, 1);
    }
  }

  return steps;
}

/**
 * The period of the home page: the last days as 24 hours each up to now — the period of the list of vacancies — and as
 * many days before it. The events of the applications carry a day and no time: they count by the local days the span
 * touches. A short period goes hour by hour, a long one day by day
 *
 * @param {number} days
 * @param {Date} now
 *
 * @returns {IDashboardPeriod}
 */
export function dashboardPeriod(days: number, now: Date): IDashboardPeriod {
  const start = new Date(now.getTime() - days * DAY_MS);
  const previousStart = new Date(start.getTime() - days * DAY_MS);
  const bucket = days <= HOURLY_PERIOD_MAX_DAYS ? DashboardBucketEnum.HOUR : DashboardBucketEnum.DAY;
  const current: IDashboardRange = { from: start, to: now, fromDay: localDay(start), untilDay: localDay(midnight(now, 1)) };
  const previous: IDashboardRange = { from: previousStart, to: start, fromDay: localDay(previousStart), untilDay: localDay(start) };

  return { current, previous, bucket, steps: stepsOf(start, now, bucket) };
}
