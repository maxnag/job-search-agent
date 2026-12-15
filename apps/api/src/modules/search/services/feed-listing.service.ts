import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { SourceFetchModeEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import { CrawlerService } from '../../crawler/services/crawler.service.js';
import { jobPostingJSONLD } from '../../extraction/helpers/job-posting-json-ld.helper.js';
import { parseFeed } from '../helpers/feed.helper.js';
import { jobPostingPosition } from '../helpers/job-posting-position.helper.js';
import { listingLink, rememberedDuplicate, storedPosition } from '../helpers/listing-memory.helper.js';
import type { IFeedEntry } from '../interfaces/feed-entry.interface.js';
import type { IFeedListing } from '../interfaces/feed-listing.interface.js';
import type { IListedPosition } from '../interfaces/listed-position.interface.js';
import type { IListingExtraction } from '../interfaces/listing-extraction.interface.js';
import type { IListingLink } from '../interfaces/listing-link.interface.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { ListingExtractionService } from './listing-extraction.service.js';

/**
 * Separator of the place given to the LLM next to a title
 *
 * @type {string}
 */
const CONTEXT_SEPARATOR = ' · ';

/**
 * Reads an RSS or Atom feed whose entries link to vacancy pages: the feed gives the links and titles, the page of each
 * new entry gives the company and the place from its JSON-LD, the LLM reads only the titles — role family and level
 */
@Injectable()
export class FeedListingService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(FeedListingService.name);

  /**
   * @param {ListingExtractionService} listingExtractionService
   * @param {CrawlerService} crawlerService
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    private readonly listingExtractionService: ListingExtractionService,
    private readonly crawlerService: CrawlerService,
    private readonly configService: ConfigService<IEnv, true>
  ) {}

  /**
   * The entries of the feed of a source
   *
   * @param {SourceRowType} source
   *
   * @throws {CrawlError} If the feed was not fetched
   * @throws {Error} `FEED_INVALID` if the source answers no RSS or Atom feed
   *
   * @returns {Promise<IFeedEntry[]>}
   */
  async fetchEntries(source: SourceRowType): Promise<IFeedEntry[]> {
    const page = await this.crawlerService.fetchPage(source.source_url, SourceFetchModeEnum.HTML);
    const entries = parseFeed(page.html, page.url);

    if (!entries) {
      throw new Error(`FEED_INVALID: source ${source.source_id} answered no RSS or Atom feed`);
    }

    return entries;
  }

  /**
   * The positions of the entries of a feed: a known entry or a duplicate whose entry has not changed from the database,
   * a new one from the JSON-LD of its page —
   * at most `FEED_PAGE_READS_PER_SCAN` pages, one at a time. An entry whose page described no posting with a company on
   * an earlier scan is not opened while it is remembered; a page that does so now is remembered, one that fails or is
   * disallowed is left for the next scan; a refusal of the site stops the reading
   *
   * @param {SourceRowType} source
   * @param {readonly IFeedEntry[]} entries
   * @param {IListingMemory} memory
   *
   * @throws {CrawlError} `SOURCE_BLOCKED` if the site refused the crawler — the source is stopped
   * @throws {Error} Any error that is not a crawl error
   *
   * @returns {Promise<IFeedListing>}
   */
  async readPages(source: SourceRowType, entries: readonly IFeedEntry[], memory: IListingMemory): Promise<IFeedListing> {
    const known: IListedPosition[] = [];
    const rememberedURLs: string[] = [];
    const ignoredURLs: string[] = [];
    const fresh: IFeedEntry[] = [];

    for (const entry of entries) {
      const vacancy = memory.vacancies.get(entry.url);
      const link = feedLink(entry);
      const duplicate = vacancy ? undefined : rememberedDuplicate(link, memory.duplicates);

      if (vacancy) {
        known.push(storedPosition(vacancy));
      } else if (duplicate) {
        known.push(duplicate);
        rememberedURLs.push(link.url);
      } else if (memory.notPostings.get(link.url) === link.hash) {
        ignoredURLs.push(link.url);
      } else {
        fresh.push(entry);
      }
    }

    const toRead = fresh.slice(0, this.configService.get('FEED_PAGE_READS_PER_SCAN', { infer: true }));
    const read: IListedPosition[] = [];
    const readLinks: IListingLink[] = [];
    const notPostings: IListingLink[] = [];
    let failed = 0;

    for (const entry of toRead) {
      const page = await this.readPage(entry);

      if (page === undefined) {
        failed++;
      } else if (page === null) {
        notPostings.push(feedLink(entry));
      } else {
        read.push(page);
        readLinks.push(feedLink(entry));
      }
    }

    if (failed > 0) {
      this.logger.warn({ message: 'Feed pages not read', source_id: source.source_id, failed, read: read.length });
    }

    return {
      entries: entries.length,
      pagesRead: toRead.length,
      known,
      read,
      readLinks,
      rememberedURLs,
      unread: fresh.length - read.length - notPostings.length,
      notPostings,
      ignoredURLs
    };
  }

  /**
   * Let the LLM read the titles of the new positions of a feed — role family and level; the company and the place stay
   * those of the page. A position the answer does not name is kept unclassified
   *
   * @param {SourceRowType} source
   * @param {IFeedListing} listing
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` or a transient LLM error
   *
   * @returns {Promise<IListingExtraction>}
   */
  async classify(source: SourceRowType, listing: IFeedListing): Promise<IListingExtraction> {
    const classification = await this.listingExtractionService.classify(
      source.source_url,
      listing.read.map(position => ({
        url: position.url,
        text: position.title,
        context: [position.city, position.country].filter(value => !!value).join(CONTEXT_SEPARATOR)
      })),
      source.source_name,
      false
    );
    const byURL = new Map(classification.positions.map(reading => [reading.url, reading]));
    const listingReadAt = new Date();
    const read = listing.read.map(position => {
      const reading = byURL.get(position.url);

      return reading
        ? { ...position, roleFamily: reading.roleFamily, level: reading.level, listingReadAt: reading.listingReadAt }
        : { ...position, listingReadAt };
    });

    this.logger.debug({
      message: 'Feed classified',
      source_id: source.source_id,
      entries: listing.entries,
      known: listing.known.length,
      read: read.length,
      classified: byURL.size,
      unread: listing.unread,
      not_postings: listing.notPostings.length,
      ignored: listing.ignoredURLs.length
    });

    return {
      pages: 1 + listing.pagesRead,
      links: listing.entries,
      positions: [...listing.known, ...read],
      reused: listing.known.length,
      ignoredURLs: listing.ignoredURLs,
      notPostings: listing.notPostings,
      readLinks: listing.readLinks,
      rememberedURLs: listing.rememberedURLs,
      gaps: [],
      unread: listing.unread
    };
  }

  /**
   * The position the page of an entry describes; null when the page has no posting with a company, undefined when it
   * failed or is disallowed
   *
   * @param {IFeedEntry} entry
   *
   * @throws {CrawlError} `SOURCE_BLOCKED` if the site refused the crawler
   * @throws {Error} Any error that is not a crawl error
   *
   * @returns {Promise<IListedPosition | null | undefined>}
   */
  private async readPage(entry: IFeedEntry): Promise<IListedPosition | null | undefined> {
    try {
      const page = await this.crawlerService.fetchPage(entry.url, SourceFetchModeEnum.HTML);
      const posting = jobPostingJSONLD(page.html);
      const position = posting ? jobPostingPosition(entry.url, posting) : undefined;

      if (!position) {
        this.logger.debug({ message: 'Feed page has no posting with a company', url: entry.url });
      }

      return position ?? null;
    } catch (error) {
      if (!(error instanceof CrawlError) || error.code === CrawlErrorCodeEnum.SOURCE_BLOCKED) {
        throw error;
      }

      this.logger.debug({ message: 'Feed page not read', url: entry.url, code: error.code });

      return undefined;
    }
  }
}

/**
 * The link of a feed entry as the listing memory stores it — its title is the text
 *
 * @param {IFeedEntry} entry
 *
 * @returns {IListingLink}
 */
function feedLink(entry: IFeedEntry): IListingLink {
  return listingLink({ url: entry.url, text: entry.title, context: '' });
}
