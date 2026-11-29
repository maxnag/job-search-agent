/**
 * A link of a listing the LLM did not take for a job posting, as it saw it
 */
export interface IListingLink {
  /**
   * Absolute URL of the link
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * Hash of the text of the link and of the text around it
   *
   * @var {string}
   */
  readonly hash: string;
}
