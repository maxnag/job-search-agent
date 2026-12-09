/**
 * The vacancy whose application a reply is tied to, sent to the API
 */
export interface IMailReplyBindRequest {
  /**
   * Vacancy id
   *
   * @var {number}
   */
  readonly vacancy_id: number;
}
