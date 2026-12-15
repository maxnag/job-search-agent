import { ApplicationStatusEnum } from '../applications/application-status.enum.js';

/**
 * The periods of the home page, in days of 24 hours up to now: the last 1, 3, 7 and 30 days
 *
 * @type {readonly number[]}
 */
export const DASHBOARD_PERIODS: readonly number[] = [1, 3, 7, 30];

/**
 * The period of the home page when its address names none
 *
 * @type {number}
 */
export const DASHBOARD_DEFAULT_PERIOD = 7;

/**
 * Time after which an application with no answer counts as silent — 14 days
 *
 * @type {number}
 */
export const SILENT_APPLICATION_MS = 1_209_600_000;

/**
 * The statuses that mean the company answered an application — a refusal included. `responded` is not one: it is the
 * automatic receipt of the CV
 *
 * @type {readonly ApplicationStatusEnum[]}
 */
export const APPLICATION_ANSWER_STATUSES: readonly ApplicationStatusEnum[] = [
  ApplicationStatusEnum.INTERVIEW,
  ApplicationStatusEnum.OFFER,
  ApplicationStatusEnum.REJECTED
];
