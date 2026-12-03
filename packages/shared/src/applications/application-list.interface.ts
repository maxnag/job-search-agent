import type { VacancyStageEnum } from '../vacancies/vacancy-stage.enum.js';
import type { ApplicationChannelEnum } from './application-channel.enum.js';
import type { ApplicationStatusEnum } from './application-status.enum.js';

/**
 * An application in the list, with its vacancy
 */
export interface IApplicationListItem {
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
   * Key of the company — its normalized name, the address of its page
   *
   * @var {string}
   */
  readonly company_key: string;

  /**
   * Country code
   *
   * @var {string | null}
   */
  readonly country: string | null;

  /**
   * Stage of the vacancy; closed — the position is gone from its listing
   *
   * @var {VacancyStageEnum}
   */
  readonly stage: VacancyStageEnum;

  /**
   * Current status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;

  /**
   * How it was sent; null — not told
   *
   * @var {ApplicationChannelEnum | null}
   */
  readonly channel: ApplicationChannelEnum | null;

  /**
   * When it was sent, ISO 8601
   *
   * @var {string}
   */
  readonly applied_at: string;

  /**
   * Date of the current status, ISO 8601
   *
   * @var {string}
   */
  readonly status_at: string;

  /**
   * The owner opened it
   *
   * @var {boolean}
   */
  readonly is_viewed: boolean;
}

/**
 * A page of the list of applications
 */
export interface IApplicationListPage {
  /**
   * Applications matching the filters, on every page
   *
   * @var {number}
   */
  readonly total: number;

  /**
   * Page number, from 1
   *
   * @var {number}
   */
  readonly page: number;

  /**
   * Page size
   *
   * @var {number}
   */
  readonly page_size: number;

  /**
   * Applications of the page
   *
   * @var {readonly IApplicationListItem[]}
   */
  readonly applications: readonly IApplicationListItem[];
}
