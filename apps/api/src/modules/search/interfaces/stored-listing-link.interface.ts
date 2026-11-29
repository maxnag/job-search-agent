import type { IListingLink } from './listing-link.interface.js';

/**
 * A stored link of a source the LLM did not take for a job posting, with the time it last read it
 */
export interface IStoredListingLink extends IListingLink {
  /**
   * When the LLM last read the link
   *
   * @var {Date}
   */
  readonly readAt: Date;
}
