import type { ApplicationStatusEnum } from '../applications/application-status.enum.js';
import type { DashboardBucketEnum } from './dashboard-bucket.enum.js';
import type { DashboardFunnelNodeEnum } from './dashboard-funnel-node.enum.js';

/**
 * What happened to the applications within a period
 */
export interface IDashboardApplicationCounts {
  /**
   * Applications sent in the period
   *
   * @var {number}
   */
  readonly sent: number;

  /**
   * Applications whose first answer came in the period
   *
   * @var {number}
   */
  readonly answered: number;

  /**
   * Applications refused in the period
   *
   * @var {number}
   */
  readonly rejected: number;

  /**
   * Applications with an interview in the period
   *
   * @var {number}
   */
  readonly interviews: number;

  /**
   * Applications with an offer in the period
   *
   * @var {number}
   */
  readonly offers: number;
}

/**
 * The vacancies found within a period in the countries asked for — the owner's countries
 */
export interface IDashboardVacancyCounts {
  /**
   * Vacancies first seen in the period in the countries asked for
   *
   * @var {number}
   */
  readonly found: number;

  /**
   * Of them, the ones that fit or almost fit the current resume of some profile
   *
   * @var {number}
   */
  readonly matched: number;
}

/**
 * Applications in one current status
 */
export interface IDashboardStatusCount {
  /**
   * Status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;

  /**
   * Applications, the silent ones not counted
   *
   * @var {number}
   */
  readonly count: number;
}

/**
 * Every application by its current status, whatever the period
 */
export interface IDashboardApplicationStatuses {
  /**
   * Applications by status
   *
   * @var {IDashboardStatusCount[]}
   */
  readonly statuses: IDashboardStatusCount[];

  /**
   * Applications with no answer — only sent, or only their receipt confirmed — sent longer ago than
   * `SILENT_APPLICATION_MS`
   *
   * @var {number}
   */
  readonly silent: number;

  /**
   * All applications
   *
   * @var {number}
   */
  readonly total: number;

  /**
   * Applications the company answered — a refusal included, an automatic receipt not
   *
   * @var {number}
   */
  readonly answered: number;
}

/**
 * One flow of the funnel: the vacancies that went from one node to the next
 */
export interface IDashboardFunnelLink {
  /**
   * Node it comes from
   *
   * @var {DashboardFunnelNodeEnum}
   */
  readonly source: DashboardFunnelNodeEnum;

  /**
   * Node it goes to
   *
   * @var {DashboardFunnelNodeEnum}
   */
  readonly target: DashboardFunnelNodeEnum;

  /**
   * Vacancies, never zero
   *
   * @var {number}
   */
  readonly value: number;
}

/**
 * One step of the activity chart
 */
export interface IDashboardActivityPoint {
  /**
   * Start of the step in the local time of the API: `YYYY-MM-DDTHH:00` for an hour, `YYYY-MM-DD` for a day
   *
   * @var {string}
   */
  readonly at: string;

  /**
   * Vacancies first seen in the countries asked for
   *
   * @var {number}
   */
  readonly vacancies: number;

  /**
   * Applications sent
   *
   * @var {number}
   */
  readonly applications: number;

  /**
   * Answers of the companies
   *
   * @var {number}
   */
  readonly answers: number;
}

/**
 * The home page: the applications and the vacancies of a period beside the period before it, the funnel of the
 * vacancies found in it, every application by status, the activity step by step and what needs the owner
 */
export interface IDashboard {
  /**
   * Days of the period, today counted
   *
   * @var {number}
   */
  readonly days: number;

  /**
   * Step of the activity
   *
   * @var {DashboardBucketEnum}
   */
  readonly bucket: DashboardBucketEnum;

  /**
   * Applications of the period
   *
   * @var {IDashboardApplicationCounts}
   */
  readonly applications: IDashboardApplicationCounts;

  /**
   * Applications of the period before
   *
   * @var {IDashboardApplicationCounts}
   */
  readonly previous_applications: IDashboardApplicationCounts;

  /**
   * Vacancies of the period
   *
   * @var {IDashboardVacancyCounts}
   */
  readonly vacancies: IDashboardVacancyCounts;

  /**
   * Vacancies of the period before
   *
   * @var {IDashboardVacancyCounts}
   */
  readonly previous_vacancies: IDashboardVacancyCounts;

  /**
   * Every application by status
   *
   * @var {IDashboardApplicationStatuses}
   */
  readonly application_statuses: IDashboardApplicationStatuses;

  /**
   * Flows of the funnel of the vacancies found in the period
   *
   * @var {IDashboardFunnelLink[]}
   */
  readonly funnel: IDashboardFunnelLink[];

  /**
   * Activity step by step, every step of the period present
   *
   * @var {IDashboardActivityPoint[]}
   */
  readonly activity: IDashboardActivityPoint[];

  /**
   * Switched-on sources the crawler stopped
   *
   * @var {number}
   */
  readonly stopped_sources: number;
}
