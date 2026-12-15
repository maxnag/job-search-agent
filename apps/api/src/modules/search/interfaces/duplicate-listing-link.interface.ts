import type { IListingLink } from './listing-link.interface.js';
import type { ListingReadingType } from './listing-reading.interface.js';

/**
 * A link the LLM read as a position that did not become a vacancy of the source by its own URL — the duplicate of
 * another vacancy — with what it read
 */
export interface IDuplicateListingLink extends IListingLink {
  /**
   * What the LLM read of the position
   *
   * @var {ListingReadingType}
   */
  readonly reading: ListingReadingType;
}
