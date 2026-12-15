import type { IListingLink } from './listing-link.interface.js';
import type { ListingReadingType } from './listing-reading.interface.js';

/**
 * A stored link of a source that is not one of its vacancies, with the time the LLM last read it
 */
export interface IStoredListingLink extends IListingLink {
  /**
   * When the LLM last read the link
   *
   * @var {Date}
   */
  readonly readAt: Date;

  /**
   * What the LLM read of the position of a duplicate; null for a link it did not take for a job posting
   *
   * @var {ListingReadingType | null}
   */
  readonly reading: ListingReadingType | null;
}
