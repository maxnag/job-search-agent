import type { ListingGapEnum } from '../enums/listing-gap.enum.js';
import type { IListedPosition } from './listed-position.interface.js';
import type { IListingLink } from './listing-link.interface.js';

/**
 * Positions of a listing and the number of pages and links they were picked from
 */
export interface IListingExtraction {
  /**
   * Pages of the listing read — a board answers in one
   *
   * @var {number}
   */
  readonly pages: number;

  /**
   * Links the pages offered — few of them in the `html` mode hint at a list drawn by JavaScript
   *
   * @var {number}
   */
  readonly links: number;

  /**
   * Positions, one per URL
   *
   * @var {readonly IListedPosition[]}
   */
  readonly positions: readonly IListedPosition[];

  /**
   * Positions taken from the database — the LLM read them on an earlier scan
   *
   * @var {number}
   */
  readonly reused: number;

  /**
   * URLs of the links not given to the LLM — it did not take them for job postings on an earlier scan, and they have
   * not changed
   *
   * @var {readonly string[]}
   */
  readonly ignoredURLs: readonly string[];

  /**
   * Links the LLM read on this scan and did not take for job postings — stored, so the next scans leave them out. An
   * answer that named no posting at all for a source with open vacancies may be a failure of the model: of its links
   * only the ones already stored as not postings, with the same text, are among them
   *
   * @var {readonly IListingLink[]}
   */
  readonly notPostings: readonly IListingLink[];

  /**
   * Links whose positions the LLM read on this scan — the ones that turn out duplicates of other vacancies are stored
   * with their reading
   *
   * @var {readonly IListingLink[]}
   */
  readonly readLinks: readonly IListingLink[];

  /**
   * URLs of the positions taken from the stored readings of duplicates — not given to the LLM
   *
   * @var {readonly string[]}
   */
  readonly rememberedURLs: readonly string[];

  /**
   * Why the scan did not see the whole listing; empty when it did
   *
   * @var {readonly ListingGapEnum[]}
   */
  readonly gaps: readonly ListingGapEnum[];

  /**
   * New entries of a feed not read this scan — beyond the page limit, or their page failed; absent for other listings
   *
   * @var {number | undefined}
   */
  readonly unread?: number;
}
