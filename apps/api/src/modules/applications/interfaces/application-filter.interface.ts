import type {
  ApplicationChannelEnum,
  ApplicationSortEnum,
  ApplicationStatusEnum,
  SortOrderEnum,
  VacancyStageEnum
} from '@job-agent/shared';

/**
 * Which applications to list: every condition given must hold
 */
export interface IApplicationFilter {
  /**
   * The company or the title contains the text, case aside
   *
   * @var {string}
   */
  readonly query?: string;

  /**
   * Current status is one of these
   *
   * @var {readonly ApplicationStatusEnum[]}
   */
  readonly statuses?: readonly ApplicationStatusEnum[];

  /**
   * Channel is one of these
   *
   * @var {readonly ApplicationChannelEnum[]}
   */
  readonly channels?: readonly ApplicationChannelEnum[];

  /**
   * The channel is not told — with `channels`, either holds
   *
   * @var {boolean}
   */
  readonly noChannel?: boolean;

  /**
   * Country of the vacancy is one of these
   *
   * @var {readonly string[]}
   */
  readonly countries?: readonly string[];

  /**
   * Sent within this many days
   *
   * @var {number}
   */
  readonly sinceDays?: number;

  /**
   * Whether the applications the owner opened are wanted; `false` leaves them out, none takes both
   *
   * @var {boolean | undefined}
   */
  readonly viewed?: boolean;
}

/**
 * The order and the page of the list
 */
export interface IApplicationPageRequest {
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
  readonly pageSize: number;

  /**
   * Order by
   *
   * @var {ApplicationSortEnum}
   */
  readonly sort: ApplicationSortEnum;

  /**
   * Direction
   *
   * @var {SortOrderEnum}
   */
  readonly order: SortOrderEnum;
}

/**
 * An application with its vacancy, as the repository reads it
 */
export interface IApplicationRow {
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
   * Key of the company
   *
   * @var {string}
   */
  readonly companyKey: string;

  /**
   * City
   *
   * @var {string | null}
   */
  readonly city: string | null;

  /**
   * Country code
   *
   * @var {string | null}
   */
  readonly country: string | null;

  /**
   * Stage of the vacancy
   *
   * @var {VacancyStageEnum}
   */
  readonly stage: VacancyStageEnum;

  /**
   * Page of the position
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * The same position on the board of the company, when its own page is never opened
   *
   * @var {string | null}
   */
  readonly textURL: string | null;

  /**
   * Current status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;

  /**
   * Channel
   *
   * @var {ApplicationChannelEnum | null}
   */
  readonly channel: ApplicationChannelEnum | null;

  /**
   * When it was sent
   *
   * @var {Date}
   */
  readonly appliedAt: Date;

  /**
   * Day of the current status, `YYYY-MM-DD`
   *
   * @var {string}
   */
  readonly statusAt: string;

  /**
   * Resume version that went with it
   *
   * @var {number | null}
   */
  readonly resumeId: number | null;

  /**
   * The owner opened it
   *
   * @var {boolean}
   */
  readonly isViewed: boolean;
}

/**
 * One page of the applications, with the number of all of them
 */
export interface IApplicationPage {
  /**
   * Applications the filter selects, on every page
   *
   * @var {number}
   */
  readonly total: number;

  /**
   * Applications of the page
   *
   * @var {readonly IApplicationRow[]}
   */
  readonly applications: readonly IApplicationRow[];
}
