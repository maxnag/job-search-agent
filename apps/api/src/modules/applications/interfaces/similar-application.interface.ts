import type { ApplicationStatusEnum } from '@job-agent/shared';

/**
 * The name and the country of a vacancy, what an application to another vacancy is compared with
 */
export interface IApplicationTarget {
  /**
   * Title
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * Company
   *
   * @var {string}
   */
  readonly company: string;

  /**
   * Country code; null — not known
   *
   * @var {string | null}
   */
  readonly country: string | null;
}

/**
 * An application to another vacancy that may be the same position, as the repository reads it
 */
export interface ISimilarApplicationRow {
  /**
   * Application id
   *
   * @var {number}
   */
  readonly applicationId: number;

  /**
   * Vacancy id
   *
   * @var {number}
   */
  readonly vacancyId: number;

  /**
   * Title of the vacancy
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * Company
   *
   * @var {string}
   */
  readonly company: string;

  /**
   * Page of the position
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * When it was sent
   *
   * @var {Date}
   */
  readonly appliedAt: Date;

  /**
   * Current status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;
}
