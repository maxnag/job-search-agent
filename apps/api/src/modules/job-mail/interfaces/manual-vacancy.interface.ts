/**
 * A vacancy the owner gives by its link, with what is known of it before its page is read
 */
export interface IManualVacancyRequest {
  /**
   * Link of the vacancy page, an http(s) URL
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * Title known before the page is read
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * Company known before the page is read
   *
   * @var {string}
   */
  readonly company: string;

  /**
   * Country known before the vacancy is stored, ISO 3166-1 alpha-2
   *
   * @var {string}
   */
  readonly country?: string;
}

/**
 * The vacancy of a link: found among the known ones, or added
 */
export interface IManualVacancy {
  /**
   * Vacancy id
   *
   * @var {number}
   */
  readonly vacancyId: number;

  /**
   * True when it was added now — its page waits to be read
   *
   * @var {boolean}
   */
  readonly created: boolean;
}
