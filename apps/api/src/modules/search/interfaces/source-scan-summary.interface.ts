import type { ListingGapEnum } from '../enums/listing-gap.enum.js';
import type { SourceScanOutcomeEnum } from '../enums/source-scan-outcome.enum.js';

/**
 * What one scan of a source did — the result of its job
 */
export interface ISourceScanSummary {
  /**
   * Source scanned
   *
   * @var {number}
   */
  readonly sourceId: number;

  /**
   * How the scan ended
   *
   * @var {SourceScanOutcomeEnum}
   */
  readonly outcome: SourceScanOutcomeEnum;

  /**
   * Pages of the listing read
   *
   * @var {number}
   */
  readonly pages: number;

  /**
   * Links on the pages
   *
   * @var {number}
   */
  readonly links: number;

  /**
   * Positions among them — found by the LLM or taken from the database
   *
   * @var {number}
   */
  readonly positions: number;

  /**
   * Positions taken from the database instead of the LLM
   *
   * @var {number}
   */
  readonly reused: number;

  /**
   * Links not given to the LLM — known not to be job postings
   *
   * @var {number}
   */
  readonly ignored: number;

  /**
   * New vacancies
   *
   * @var {number}
   */
  readonly created: number;

  /**
   * Positions dropped by the filter, new and known
   *
   * @var {number}
   */
  readonly skipped: number;

  /**
   * Vacancies gone from the page
   *
   * @var {number}
   */
  readonly closed: number;

  /**
   * Vacancies queued for extraction: new ones and extracted ones due for a recheck
   *
   * @var {number}
   */
  readonly queued: number;

  /**
   * New entries of a feed left for the next scan — beyond the page limit, or their page failed; 0 for other sources
   *
   * @var {number}
   */
  readonly unread: number;

  /**
   * Why the listing was not seen whole — the reason nothing was closed; empty when it was
   *
   * @var {readonly ListingGapEnum[]}
   */
  readonly gaps: readonly ListingGapEnum[];
}
