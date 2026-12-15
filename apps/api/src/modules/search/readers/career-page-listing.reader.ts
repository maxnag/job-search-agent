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
   * HTML and is tried again at its next empty scan; what the LLM read of the links of both is remembered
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
    const read = await this.readLinks(context, listing);

    if (source.source_fetch_mode !== SourceFetchModeEnum.HTML || read.positions.length > 0 || (await context.isSwitchedOff())) {
      return read;
    }

    const rendered = await this.readRendered(context);

    if (!rendered) {
      return read;
    }

    return rendered.positions.length > 0 ? rendered : withLinksOf(read, rendered);
  }

  /**
   * Read the page of a plain HTML source in the browser; positions found there switch the source to `rendered`. Any
   * failure keeps the source as it is — the plain HTML reading stands —, except a refusal of the LLM for money: the scan
   * fails and waits for the top-up
   *
   * @param {IListingReadContext} context
   *
   * @throws {Error} `LLM_OUT_OF_FUNDS` if the Anthropic API refused for money
   *
   * @returns {Promise<IListingExtraction | undefined>}
   */
  private async readRendered(context: IListingReadContext): Promise<IListingExtraction | undefined> {
    const { source } = context;

    try {
      const read = await this.readLinks(context, await this.listingPagesService.read(source.source_url, SourceFetchModeEnum.RENDERED));

      if (read.positions.length === 0) {
        this.logger.debug({ message: 'Rendered page has no positions either', source_id: source.source_id });

        return read;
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
   * @param {IListingReadContext} context
   * @param {IListingLinks} listing
   *
   * @returns {Promise<IListingExtraction>}
   */
  private async readLinks(context: IListingReadContext, listing: IListingLinks): Promise<IListingExtraction> {
    const { source } = context;

    return this.listingExtractionService.extract(
      listing,
      source.source_name,
      await this.listingMemoryService.findOne(
        source.source_id,
        listing.candidates.map(candidate => candidate.url)
      ),
      context.hasOpenVacancies
    );
  }
}

/**
 * The plain HTML reading of a page with no positions, with the links of its reading in the browser that found none
 * either — so the links of both are remembered and kept, and a gap of either keeps the stored ones from being forgotten
 *
 * @param {IListingExtraction} read
 * @param {IListingExtraction} rendered
 *
 * @returns {IListingExtraction}
 */
function withLinksOf(read: IListingExtraction, rendered: IListingExtraction): IListingExtraction {
  const renderedURLs = new Set(rendered.notPostings.map(link => link.url));

  return {
    ...read,
    ignoredURLs: [...new Set([...read.ignoredURLs, ...rendered.ignoredURLs])],
    notPostings: [...read.notPostings.filter(link => !renderedURLs.has(link.url)), ...rendered.notPostings],
    gaps: [...new Set([...read.gaps, ...rendered.gaps])]
  };
}
