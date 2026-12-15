import type { ApplicationStatusEnum, VacancyActionKindEnum } from '@job-agent/shared';

/**
 * The vacancies of the funnel that share one way: screened out or not, their verdict, the owner's last choice and their application
 */
export interface IDashboardFunnelRow {
  /**
   * Whether the code screened them out by company, role, level or place
   *
   * @var {boolean}
   */
  readonly screened: boolean;

  /**
   * Whether they are closed
   *
   * @var {boolean}
   */
  readonly closed: boolean;

  /**
   * Whether the current resume of some profile gave them a verdict
   *
   * @var {boolean}
   */
  readonly hasVerdict: boolean;

  /**
   * Whether they fit or almost fit some profile
   *
   * @var {boolean}
   */
  readonly matched: boolean;

  /**
   * The owner's last choice, null when none
   *
   * @var {VacancyActionKindEnum | null}
   */
  readonly lastAction: VacancyActionKindEnum | null;

  /**
   * Current status of their application, null when there is none
   *
   * @var {ApplicationStatusEnum | null}
   */
  readonly status: ApplicationStatusEnum | null;

  /**
   * Whether the company ever answered the application — a receipt is not an answer
   *
   * @var {boolean}
   */
  readonly answered: boolean;

  /**
   * Whether the application ever got an automatic receipt
   *
   * @var {boolean}
   */
  readonly autoReplied: boolean;

  /**
   * Whether the application ever reached an interview — an offer counts
   *
   * @var {boolean}
   */
  readonly interview: boolean;

  /**
   * Whether the application ever got an offer
   *
   * @var {boolean}
   */
  readonly offer: boolean;

  /**
   * Whether the application was ever refused
   *
   * @var {boolean}
   */
  readonly rejected: boolean;

  /**
   * Vacancies
   *
   * @var {number}
   */
  readonly count: number;
}

/**
 * Applications of one current status
 */
export interface IDashboardStatusRow {
  /**
   * Status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;

  /**
   * Applications that are not silent
   *
   * @var {number}
   */
  readonly count: number;

  /**
   * Silent applications
   *
   * @var {number}
   */
  readonly silent: number;

  /**
   * Applications the company answered
   *
   * @var {number}
   */
  readonly answered: number;
}

/**
 * What one step of the activity counts
 */
export interface IDashboardStepCount {
  /**
   * Start of the step
   *
   * @var {string}
   */
  readonly at: string;

  /**
   * Records
   *
   * @var {number}
   */
  readonly count: number;
}

/**
 * The activity of a period by kind, only the steps that have something
 */
export interface IDashboardActivityRows {
  /**
   * Vacancies first seen
   *
   * @var {IDashboardStepCount[]}
   */
  readonly vacancies: IDashboardStepCount[];

  /**
   * Applications sent
   *
   * @var {IDashboardStepCount[]}
   */
  readonly applications: IDashboardStepCount[];

  /**
   * Answers of the companies
   *
   * @var {IDashboardStepCount[]}
   */
  readonly answers: IDashboardStepCount[];
}
