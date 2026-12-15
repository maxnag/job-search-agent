import type { IDuplicateListingLink } from './duplicate-listing-link.interface.js';
import type { IListingLink } from './listing-link.interface.js';

/**
 * What one scan stores of the links of a source that are not its vacancies
 */
export interface IListingLinksReplacement {
  /**
   * Source scanned
   *
   * @var {number}
   */
  readonly sourceId: number;

  /**
   * Links the LLM read on this scan and did not take for job postings
   *
   * @var {readonly IListingLink[]}
   */
  readonly notPostings: readonly IListingLink[];

  /**
   * Links the LLM read on this scan as duplicates of other vacancies
   *
   * @var {readonly IDuplicateListingLink[]}
   */
  readonly duplicates: readonly IDuplicateListingLink[];

  /**
   * Stored links left out of the LLM on this scan — kept as they are
   *
   * @var {readonly string[]}
   */
  readonly keptURLs: readonly string[];

  /**
   * Whether the stored links of the source neither read nor kept are deleted — false when the scan did not see the
   * whole listing
   *
   * @var {boolean}
   */
  readonly forget: boolean;
}
