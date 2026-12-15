/**
 * The vacancy whose application a reply is tied to, sent to the API — by its id; it must have an application
 */
export interface IMailReplyBindRequest {
  /**
   * Vacancy id
   *
   * @var {number}
   */
  readonly vacancy_id: number;
}

/**
 * The vacancy whose application a reply is tied to, sent to the API — by its link; the vacancy is found or added and
 * its application opened
 */
export interface IMailReplyBindURLRequest {
  /**
   * Link of the vacancy page, an http(s) URL
   *
   * @var {string}
   */
  readonly url: string;
}
