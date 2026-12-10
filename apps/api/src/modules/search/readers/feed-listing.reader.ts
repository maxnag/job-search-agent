import { Injectable } from '@nestjs/common';

import { SourceFetchModeEnum } from '@job-agent/shared';

import type { IFeedListing } from '../interfaces/feed-listing.interface.js';
import type { IListingExtraction } from '../interfaces/listing-extraction.interface.js';
import type { IListingReadContext } from '../interfaces/listing-read-context.interface.js';
import type { IListingReader } from '../interfaces/listing-reader.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { FeedListingService } from '../services/feed-listing.service.js';
import { ListingMemoryService } from '../services/listing-memory.service.js';

/**
 * Reads an RSS or Atom feed: the entries and the pages of the new ones are fetched, the LLM reads the titles
 */
@Injectable()
export class FeedListingReader implements IListingReader<IFeedListing> {
  /**
   * Fetch modes of the sources it reads
   *
   * @var {readonly SourceFetchModeEnum[]}
   */
  readonly modes: readonly SourceFetchModeEnum[] = [SourceFetchModeEnum.FEED];

  /**
   * A feed shows only its latest entries — a vacancy gone from it is not closed
   *
   * @var {boolean}
   */
  readonly closesUnseen = false;

  /**
   * @param {FeedListingService} feedListingService
   * @param {ListingMemoryService} listingMemoryService
   */
  constructor(
    private readonly feedListingService: FeedListingService,
    private readonly listingMemoryService: ListingMemoryService
  ) {}

  /**
   * Fetch the feed of a source and the pages of its new entries, with what earlier scans read of them
   *
   * @param {SourceRowType} source
   *
   * @throws {CrawlError} If the feed was not fetched, or the site refused the crawler on a page
   * @throws {Error} `FEED_INVALID` if the source answers no RSS or Atom feed
   *
   * @returns {Promise<IFeedListing>}
   */
  async fetch(source: SourceRowType): Promise<IFeedListing> {
    const entries = await this.feedListingService.fetchEntries(source);
    const memory = await this.listingMemoryService.findOne(
      source.source_id,
      entries.map(entry => entry.url)
    );

    return this.feedListingService.readPages(source, entries, memory);
  }

  /**
   * Let the LLM read the titles of the new positions of the feed
   *
   * @param {IListingReadContext} context
   * @param {IFeedListing} feed
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` or a transient LLM error
   *
   * @returns {Promise<IListingExtraction>}
   */
  async read(context: IListingReadContext, feed: IFeedListing): Promise<IListingExtraction> {
    return this.feedListingService.classify(context.source, feed);
  }
}
