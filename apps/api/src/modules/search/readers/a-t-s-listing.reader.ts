import { Injectable } from '@nestjs/common';

import { SourceFetchModeEnum } from '@job-agent/shared';

import type { IATSListing } from '../../ats/interfaces/a-t-s-client.interface.js';
import type { IListingExtraction } from '../interfaces/listing-extraction.interface.js';
import type { IListingReadContext } from '../interfaces/listing-read-context.interface.js';
import type { IListingReader } from '../interfaces/listing-reader.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { ATSListingService } from '../services/a-t-s-listing.service.js';
import { ListingMemoryService } from '../services/listing-memory.service.js';

/**
 * Reads the board of an applicant tracking system through its public API — every position is a posting, the LLM reads
 * the titles of the new ones
 */
@Injectable()
export class ATSListingReader implements IListingReader<IATSListing> {
  /**
   * Fetch modes of the sources it reads
   *
   * @var {readonly SourceFetchModeEnum[]}
   */
  readonly modes: readonly SourceFetchModeEnum[] = [SourceFetchModeEnum.ATS];

  /**
   * A board lists every open position of the company
   *
   * @var {boolean}
   */
  readonly closesUnseen = true;

  /**
   * @param {ATSListingService} atsListingService
   * @param {ListingMemoryService} listingMemoryService
   */
  constructor(
    private readonly atsListingService: ATSListingService,
    private readonly listingMemoryService: ListingMemoryService
  ) {}

  /**
   * Fetch the positions of the board of the source
   *
   * @param {SourceRowType} source
   *
   * @throws {CrawlError} If the board was not fetched
   * @throws {Error} `SOURCE_URL_NOT_ATS` or `ATS_RESPONSE_INVALID` — failures of the source
   *
   * @returns {Promise<IATSListing>}
   */
  async fetch(source: SourceRowType): Promise<IATSListing> {
    return this.atsListingService.fetch(source);
  }

  /**
   * Classify the positions of the board with the profiles and what earlier scans read of them
   *
   * @param {IListingReadContext} context
   * @param {IATSListing} board
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` or a transient LLM / database error
   *
   * @returns {Promise<IListingExtraction>}
   */
  async read(context: IListingReadContext, board: IATSListing): Promise<IListingExtraction> {
    const memory = await this.listingMemoryService.findOne(
      context.source.source_id,
      board.positions.map(position => position.url)
    );

    return this.atsListingService.classify(context.source, board, context.profiles, memory);
  }
}
