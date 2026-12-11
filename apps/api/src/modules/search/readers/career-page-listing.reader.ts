import { Injectable, Logger } from '@nestjs/common';

import { SourceFetchModeEnum } from '@job-agent/shared';

import { isOutOfFundsError } from '../../billing/helpers/out-of-funds-error.helper.js';
import type { IListingExtraction } from '../interfaces/listing-extraction.interface.js';
import type { IListingLinks } from '../interfaces/listing-links.interface.js';
import type { IListingReadContext } from '../interfaces/listing-read-context.interface.js';
import type { IListingReader } from '../interfaces/listing-reader.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { SourceRepository } from '../repositories/source.repository.js';
import { ListingExtractionService } from '../services/listing-extraction.service.js';
import { ListingMemoryService } from '../services/listing-memory.service.js';
import { ListingPagesService } from '../services/listing-pages.service.js';

/**
 * Reads a career page — its pages fetched as plain HTML or in a browser, the LLM picks the postings among the links. A
 * plain HTML page with no posting is opened once in the browser, and the source switched to `rendered` when postings
 * show there
 */
@Injectable()
export class CareerPageListingReader implements IListingReader<IListingLinks> {
  /**
   * Fetch modes of the sources it reads
   *
   * @var {readonly SourceFetchModeEnum[]}
   */
  readonly modes: readonly SourceFetchModeEnum[] = [SourceFetchModeEnum.HTML, SourceFetchModeEnum.RENDERED];

  /**
   * A career page shows every open position of the company
   *
   * @var {boolean}
   */
  readonly closesUnseen = true;

  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(CareerPageListingReader.name);

  /**
   * @param {ListingPagesService} listingPagesService
   * @param {ListingExtractionService} listingExtractionService
   * @param {ListingMemoryService} listingMemoryService
   * @param {SourceRepository} sourceRepository
   */
  constructor(
    private readonly listingPagesService: ListingPagesService,
    private readonly listingExtractionService: ListingExtractionService,
    private readonly listingMemoryService: ListingMemoryService,
    private readonly sourceRepository: SourceRepository
  ) {}

  /**
   * Fetch the pages of the listing in the mode of the source
   *
   * @param {SourceRowType} source
   *
   * @throws {CrawlError} If the first page was not fetched
   *
   * @returns {Promise<IListingLinks>}
   */
  async fetch(source: SourceRowType): Promise<IListingLinks> {
    return this.listingPagesService.read(source.source_url, source.source_fetch_mode);
  }

  /**
   * Read the links of a career page. A plain HTML page in which no posting was found is opened once in the browser —
   * unless the source was switched off meanwhile: the list of a page drawn by its scripts is there only, and when
   * postings show up, the source is fetched so from now on. A page with no posting in the browser either stays plain
   * HTML and is tried again at its next empty scan
   *
   * @param {IListingReadContext} context
   * @param {IListingLinks} listing
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` or a transient LLM / database error of the plain HTML reading;
   *   `LLM_OUT_OF_FUNDS` of the reading in the browser too
   *
   * @returns {Promise<IListingExtraction>}
   */
  async read(context: IListingReadContext, listing: IListingLinks): Promise<IListingExtraction> {
    const { source } = context;
    const read = await this.readLinks(source, listing);

    if (source.source_fetch_mode !== SourceFetchModeEnum.HTML || read.positions.length > 0 || (await context.isSwitchedOff())) {
      return read;
    }

    return (await this.readRendered(source)) ?? read;
  }

  /**
   * Read the page of a plain HTML source in the browser; positions found there switch the source to `rendered`. Any
   * failure keeps the source as it is — the plain HTML reading stands —, except a refusal of the LLM for money: the scan
   * fails and waits for the top-up
   *
   * @param {SourceRowType} source
   *
   * @throws {Error} `LLM_OUT_OF_FUNDS` if the Anthropic API refused for money
   *
   * @returns {Promise<IListingExtraction | undefined>}
   */
  private async readRendered(source: SourceRowType): Promise<IListingExtraction | undefined> {
    try {
      const read = await this.readLinks(source, await this.listingPagesService.read(source.source_url, SourceFetchModeEnum.RENDERED));

      if (read.positions.length === 0) {
        this.logger.debug({ message: 'Rendered page has no positions either', source_id: source.source_id });

        return undefined;
      }

      await this.sourceRepository.setFetchMode(source.source_id, SourceFetchModeEnum.RENDERED);
      this.logger.log({
        message: 'Source fetch mode switched',
        source_id: source.source_id,
        from: SourceFetchModeEnum.HTML,
        to: SourceFetchModeEnum.RENDERED,
        positions: read.positions.length
      });

      return read;
    } catch (error) {
      if (isOutOfFundsError(error)) {
        throw error;
      }

      this.logger.warn({ message: 'Rendered page not read', source_id: source.source_id, reason: (error as Error).message });

      return undefined;
    }
  }

  /**
   * Let the LLM pick the postings among the links of a listing, with what earlier scans read of them
   *
   * @param {SourceRowType} source
   * @param {IListingLinks} listing
   *
   * @returns {Promise<IListingExtraction>}
   */
  private async readLinks(source: SourceRowType, listing: IListingLinks): Promise<IListingExtraction> {
    return this.listingExtractionService.extract(
      listing,
      source.source_name,
      await this.listingMemoryService.findOne(
        source.source_id,
        listing.candidates.map(candidate => candidate.url)
      )
    );
  }
}
