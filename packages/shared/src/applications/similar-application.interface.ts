import type { ApplicationStatusEnum } from './application-status.enum.js';

/**
 * An application to another vacancy of the same country whose company and title match by words — maybe the same
 * position; the owner opens both and decides
 */
export interface ISimilarApplication {
  /**
   * Application id
   *
   * @var {number}
   */
  readonly application_id: number;

  /**
   * Vacancy id
   *
   * @var {number}
   */
  readonly vacancy_id: number;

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
   * When it was sent, ISO 8601
   *
   * @var {string}
   */
  readonly applied_at: string;

  /**
   * Current status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;
}
