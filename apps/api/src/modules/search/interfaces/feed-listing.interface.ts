import type { IListedPosition } from './listed-position.interface.js';
import type { IListingLink } from './listing-link.interface.js';

/**
 * What a scan fetched of an RSS or Atom feed: the positions of its entries — the known ones from the database, the new
 * ones from the JSON-LD of their pages — before the LLM reads the titles of the new ones
 */
export interface IFeedListing {
  /**
   * Entries of the feed
   *
   * @var {number}
   */
  readonly entries: number;

  /**
   * Vacancy pages opened
   *
   * @var {number}
   */
  readonly pagesRead: number;

  /**
   * Positions of entries known from earlier scans, as the database has them
   *
   * @var {readonly IListedPosition[]}
   */
  readonly known: readonly IListedPosition[];

  /**
   * Positions read from the pages of new entries — no role family and level yet
   *
   * @var {readonly IListedPosition[]}
   */
  readonly read: readonly IListedPosition[];

  /**
   * New entries not read this scan: beyond the page limit, or their page failed
   *
   * @var {number}
   */
  readonly unread: number;

  /**
   * Entries whose page describes no posting with a company (a board hides the company of an anonymous posting) —
   * remembered, so their pages are not opened again for `LISTING_LINK_FORGET_DAYS`
   *
   * @var {readonly IListingLink[]}
   */
  readonly notPostings: readonly IListingLink[];

  /**
   * Links of entries remembered as no posting and not opened on this scan
   *
   * @var {readonly string[]}
   */
  readonly ignoredURLs: readonly string[];
}
