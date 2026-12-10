import type { SourceFetchModeEnum } from '@job-agent/shared';

import type { IListingExtraction } from './listing-extraction.interface.js';
import type { IListingReadContext } from './listing-read-context.interface.js';
import type { SourceRowType } from './source-row.interface.js';

/**
 * Reads the listing of the sources of its fetch modes in two steps: `fetch` asks the site — a refusal stops the source —,
 * `read` lets the LLM read what was fetched
 *
 * @template TFetched What the fetch gives the reading
 */
export interface IListingReader<TFetched = unknown> {
  /**
   * Fetch modes of the sources it reads
   *
   * @var {readonly SourceFetchModeEnum[]}
   */
  readonly modes: readonly SourceFetchModeEnum[];

  /**
   * Whether a scan closes the open vacancies of the source its listing no longer shows — false for a listing that shows
   * only a part, such as the latest entries of a feed
   *
   * @var {boolean}
   */
  readonly closesUnseen: boolean;

  /**
   * Fetch the listing of a source
   *
   * @param {SourceRowType} source
   *
   * @throws {CrawlError} If the site was not read; `SOURCE_BLOCKED` and `ROBOTS_DISALLOWED` stop the source
   * @throws {Error} A failure of the source, whose code `SourceScanOrchestrator` records on it
   *
   * @returns {Promise<TFetched>}
   */
  fetch(source: SourceRowType): Promise<TFetched>;

  /**
   * Read what was fetched — the positions of the listing with what earlier scans read of it
   *
   * @param {IListingReadContext} context
   * @param {TFetched} fetched
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` or a transient LLM / database error
   *
   * @returns {Promise<IListingExtraction>}
   */
  read(context: IListingReadContext, fetched: TFetched): Promise<IListingExtraction>;
}
