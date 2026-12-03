import type { CompanySortEnum, SortOrderEnum } from '@job-agent/shared';

/**
 * Which companies to list: every condition given must hold
 */
export interface ICompanyFilter {
  /**
   * The name of the company contains the text, case aside
   *
   * @var {string}
   */
  readonly query?: string;

  /**
   * Only the vacancies in one of these countries count
   *
   * @var {readonly string[]}
   */
  readonly countries?: readonly string[];

  /**
   * Only the companies with an open vacancy that fits or almost fits
   *
   * @var {boolean}
   */
  readonly matched?: boolean;

  /**
   * The closed vacancies count too
   *
   * @var {boolean}
   */
  readonly closed?: boolean;

  /**
   * One company by its key
   *
   * @var {string}
   */
  readonly companyKey?: string;
}

/**
 * Which page of the companies, in which order
 */
export interface ICompanyPageRequest {
  /**
   * Page number, from 1
   *
   * @var {number}
   */
  readonly page: number;

  /**
   * Companies per page
   *
   * @var {number}
   */
  readonly pageSize: number;

  /**
   * Order
   *
   * @var {CompanySortEnum}
   */
  readonly sort: CompanySortEnum;

  /**
   * Direction
   *
   * @var {SortOrderEnum}
   */
  readonly order: SortOrderEnum;
}

/**
 * A source the vacancies of a company come from
 */
export interface ICompanyRowSource {
  /**
   * Source id
   *
   * @var {number}
   */
  readonly sourceId: number;

  /**
   * Source name
   *
   * @var {string}
   */
  readonly name: string;
}

/**
 * A company as the repository reads it
 */
export interface ICompanyRow {
  /**
   * Key of the company
   *
   * @var {string}
   */
  readonly companyKey: string;

  /**
   * The spelling of the name its vacancies use most
   *
   * @var {string}
   */
  readonly name: string;

  /**
   * Open vacancies
   *
   * @var {number}
   */
  readonly vacancies: number;

  /**
   * Closed vacancies among the counted ones
   *
   * @var {number}
   */
  readonly closed: number;

  /**
   * Open vacancies that fit some profile
   *
   * @var {number}
   */
  readonly fit: number;

  /**
   * Open vacancies that almost fit some profile and fit none
   *
   * @var {number}
   */
  readonly almost: number;

  /**
   * Vacancies whose latest choice is *Interested*
   *
   * @var {number}
   */
  readonly interested: number;

  /**
   * Vacancies whose latest choice is *Applied*
   *
   * @var {number}
   */
  readonly applied: number;

  /**
   * Country codes
   *
   * @var {string[]}
   */
  readonly countries: string[];

  /**
   * Sources
   *
   * @var {ICompanyRowSource[]}
   */
  readonly sources: ICompanyRowSource[];

  /**
   * When a vacancy was last seen
   *
   * @var {Date}
   */
  readonly lastSeenAt: Date;

  /**
   * The owner opened it
   *
   * @var {boolean}
   */
  readonly isViewed: boolean;
}

/**
 * One page of the companies with the number of all of them
 */
export interface ICompanyPage {
  /**
   * Companies the filter selects
   *
   * @var {number}
   */
  readonly total: number;

  /**
   * Companies of the page
   *
   * @var {readonly ICompanyRow[]}
   */
  readonly companies: readonly ICompanyRow[];
}
