/**
 * A source a company's vacancies came from
 */
export interface ICompanySource {
  /**
   * Source id
   *
   * @var {number}
   */
  readonly source_id: number;

  /**
   * Name
   *
   * @var {string}
   */
  readonly name: string;
}

/**
 * A company — every vacancy whose company has one normalized name — with what its vacancies count
 */
export interface ICompanySummary {
  /**
   * Key of the company — its normalized name, the address of its page
   *
   * @var {string}
   */
  readonly company_key: string;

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
   * Closed vacancies, counted only when the closed ones were asked for
   *
   * @var {number}
   */
  readonly closed: number;

  /**
   * Open vacancies that fit the current resume of some profile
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
   * Vacancies whose latest choice of the owner is *Interested*
   *
   * @var {number}
   */
  readonly interested: number;

  /**
   * Vacancies whose latest choice of the owner is *Applied*
   *
   * @var {number}
   */
  readonly applied: number;

  /**
   * Country codes of the vacancies
   *
   * @var {readonly string[]}
   */
  readonly countries: readonly string[];

  /**
   * Sources of the vacancies, by name
   *
   * @var {readonly ICompanySource[]}
   */
  readonly sources: readonly ICompanySource[];

  /**
   * When a vacancy of the company was last seen, ISO 8601
   *
   * @var {string}
   */
  readonly last_seen_at: string;

  /**
   * The owner opened it
   *
   * @var {boolean}
   */
  readonly is_viewed: boolean;
}

/**
 * One page of the list of companies
 */
export interface ICompanyListPage {
  /**
   * Companies the filter selects, on every page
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
   * Companies per page
   *
   * @var {number}
   */
  readonly page_size: number;

  /**
   * Companies of the page
   *
   * @var {readonly ICompanySummary[]}
   */
  readonly companies: readonly ICompanySummary[];
}
