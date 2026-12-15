import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RoleFamilyEnum, SeniorityLevelEnum, SourceFetchModeEnum, WorkModeEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import type { IFetchedPage } from '../../crawler/interfaces/fetched-page.interface.js';
import { CrawlerService } from '../../crawler/services/crawler.service.js';
import type { IListedVacancy } from '../../vacancies/interfaces/listed-vacancy.interface.js';
import { listingLink } from '../helpers/listing-memory.helper.js';
import type { IFeedEntry } from '../interfaces/feed-entry.interface.js';
import type { IFeedListing } from '../interfaces/feed-listing.interface.js';
import type { IListedPosition } from '../interfaces/listed-position.interface.js';
import type { IListingLink } from '../interfaces/listing-link.interface.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { FeedListingService } from './feed-listing.service.js';
import { ListingExtractionService } from './listing-extraction.service.js';

const FEED_URL = 'https://jobs.example.com/rss/';

const SOURCE = {
  source_id: 7,
  source_name: 'Jobs',
  source_url: FEED_URL,
  source_fetch_mode: SourceFetchModeEnum.FEED
} as SourceRowType;

const NO_MEMORY: IListingMemory = {
  vacancies: new Map(),
  notPostings: new Map(),
  staleNotPostings: new Map(),
  duplicates: new Map(),
  storedHashes: new Map()
};

const READ_AT = new Date('2026-12-01T10:00:00Z');

/**
 * Link of a vacancy page of the feed
 *
 * @param {number} id
 *
 * @returns {string}
 */
function jobURL(id: number): string {
  return `https://jobs.example.com/jobs/${id}/`;
}

/**
 * An entry of the feed
 *
 * @param {number} id
 *
 * @returns {IFeedEntry}
 */
function entry(id: number): IFeedEntry {
  return { url: jobURL(id), title: `Developer ${id}`, publishedAt: null };
}

/**
 * The link of a feed entry as the memory hashes it — its title is the text
 *
 * @param {IFeedEntry} feedEntry
 *
 * @returns {IListingLink}
 */
function feedLink(feedEntry: IFeedEntry): IListingLink {
  return listingLink({ url: feedEntry.url, text: feedEntry.title, context: '' });
}

/**
 * A vacancy page whose JSON-LD names the given company
 *
 * @param {string | undefined} company
 *
 * @returns {string}
 */
function postingPage(company: string | undefined): string {
  const posting = {
    '@type': 'JobPosting',
    title: 'Backend Developer',
    ...(company === undefined ? {} : { hiringOrganization: { name: company } }),
    jobLocation: { address: { addressLocality: 'Kyiv', addressCountry: 'Ukraine' } }
  };

  return `<html><head><script type="application/ld+json">${JSON.stringify(posting)}</script></head></html>`;
}

/**
 * A fetched page
 *
 * @param {string} url
 * @param {string} html
 *
 * @returns {IFetchedPage}
 */
function page(url: string, html: string): IFetchedPage {
  return { url, status: 200, headers: {}, html };
}

/**
 * A vacancy an earlier scan wrote for an entry
 *
 * @param {number} id
 *
 * @returns {IListedVacancy}
 */
function storedVacancy(id: number): IListedVacancy {
  return {
    url: jobURL(id),
    title: 'Backend Developer',
    company: 'Northwind',
    country: 'UA',
    city: 'Kyiv',
    workMode: WorkModeEnum.REMOTE,
    roleFamily: RoleFamilyEnum.BACKEND,
    level: SeniorityLevelEnum.SENIOR,
    listingReadAt: READ_AT
  };
}

/**
 * A position read from the page of an entry
 *
 * @param {number} id
 *
 * @returns {IListedPosition}
 */
function readPosition(id: number): IListedPosition {
  return {
    url: jobURL(id),
    title: 'Backend Developer',
    company: 'Northwind',
    country: 'UA',
    city: 'Kyiv',
    workMode: null,
    roleFamily: null,
    level: null
  };
}

describe('FeedListingService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: FeedListingService;
  let listingExtraction: DeepMocked<ListingExtractionService>;
  let crawler: DeepMocked<CrawlerService>;

  beforeEach(async () => {
    listingExtraction = createMock<ListingExtractionService>();
    crawler = createMock<CrawlerService>();
    moduleFixture = await Test.createTestingModule({
      providers: [
        FeedListingService,
        { provide: ListingExtractionService, useValue: listingExtraction },
        { provide: CrawlerService, useValue: crawler },
        { provide: ConfigService, useValue: createConfigMock({ FEED_PAGE_READS_PER_SCAN: 2 }) }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(FeedListingService);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('fetchEntries', () => {
    it('reads the entries of the feed as plain HTML, relative links against the address it answered from', async () => {
      crawler.fetchPage.mockResolvedValue(
        page(FEED_URL, '<rss version="2.0"><channel><item><title>Developer 1</title><link>/jobs/1/</link></item></channel></rss>')
      );

      await expect(subjectUnderTest.fetchEntries(SOURCE)).resolves.toEqual([entry(1)]);
      expect(crawler.fetchPage).toHaveBeenCalledWith(FEED_URL, 'html');
    });

    it('throws FEED_INVALID when the source answers no feed', async () => {
      crawler.fetchPage.mockResolvedValue(page(FEED_URL, '<html><body>Moved</body></html>'));

      await expect(subjectUnderTest.fetchEntries(SOURCE)).rejects.toThrow('FEED_INVALID: source 7');
    });

    it('passes a crawl error on', async () => {
      const blocked = new CrawlError(CrawlErrorCodeEnum.SOURCE_BLOCKED, 'jobs.example.com: 403');

      crawler.fetchPage.mockRejectedValue(blocked);

      await expect(subjectUnderTest.fetchEntries(SOURCE)).rejects.toBe(blocked);
    });
  });

  describe('readPages', () => {
    it('takes a known entry from the database and reads the page of a new one', async () => {
      crawler.fetchPage.mockResolvedValue(page(jobURL(2), postingPage('Northwind')));

      const listing = await subjectUnderTest.readPages(SOURCE, [entry(1), entry(2)], {
        ...NO_MEMORY,
        vacancies: new Map([[jobURL(1), storedVacancy(1)]])
      });

      expect(crawler.fetchPage).toHaveBeenCalledTimes(1);
      expect(crawler.fetchPage).toHaveBeenCalledWith(jobURL(2), 'html');
      expect(listing).toEqual({
        entries: 2,
        pagesRead: 1,
        known: [{ ...storedVacancy(1) }],
        read: [readPosition(2)],
        readLinks: [feedLink(entry(2))],
        rememberedURLs: [],
        unread: 0,
        notPostings: [],
        ignoredURLs: []
      });
    });

    it('takes a duplicate read before from its reading without opening its page, while its entry is the same', async () => {
      const duplicate = { ...readPosition(1), company: 'Contoso' };
      const memory = { ...NO_MEMORY, duplicates: new Map([[jobURL(1), { hash: feedLink(entry(1)).hash, position: duplicate }]]) };

      const listing = await subjectUnderTest.readPages(SOURCE, [entry(1)], memory);

      expect(crawler.fetchPage).not.toHaveBeenCalled();
      expect(listing).toMatchObject({ known: [duplicate], rememberedURLs: [jobURL(1)], pagesRead: 0, read: [] });

      crawler.fetchPage.mockResolvedValue(page(jobURL(1), postingPage('Northwind')));

      const renamed = await subjectUnderTest.readPages(SOURCE, [{ ...entry(1), title: 'Developer One' }], memory);

      expect(renamed).toMatchObject({ known: [], rememberedURLs: [], pagesRead: 1 });
    });

    it('opens at most FEED_PAGE_READS_PER_SCAN pages, the rest wait for the next scan', async () => {
      crawler.fetchPage.mockImplementation(url => Promise.resolve(page(url, postingPage('Northwind'))));

      const listing = await subjectUnderTest.readPages(SOURCE, [entry(1), entry(2), entry(3)], NO_MEMORY);

      expect(crawler.fetchPage).toHaveBeenCalledTimes(2);
      expect(listing).toMatchObject({ pagesRead: 2, unread: 1 });
      expect(listing.read.map(position => position.url)).toEqual([jobURL(1), jobURL(2)]);
    });

    it('remembers a page without a posting or without a company, not counted as unread', async () => {
      crawler.fetchPage.mockImplementation(url =>
        Promise.resolve(page(url, url === jobURL(1) ? postingPage(undefined) : '<html><body>No data</body></html>'))
      );

      const listing = await subjectUnderTest.readPages(SOURCE, [entry(1), entry(2)], NO_MEMORY);

      expect(listing.read).toEqual([]);
      expect(listing.unread).toBe(0);
      expect(listing.notPostings).toEqual([
        listingLink({ url: jobURL(1), text: 'Developer 1', context: '' }),
        listingLink({ url: jobURL(2), text: 'Developer 2', context: '' })
      ]);
    });

    it('does not open a page remembered as no posting while its title stays the same', async () => {
      const remembered = listingLink({ url: jobURL(1), text: 'Developer 1', context: '' });
      const memory = { ...NO_MEMORY, notPostings: new Map([[remembered.url, remembered.hash]]) };

      crawler.fetchPage.mockImplementation(url => Promise.resolve(page(url, postingPage('Northwind'))));

      const same = await subjectUnderTest.readPages(SOURCE, [entry(1)], memory);
      const renamed = await subjectUnderTest.readPages(SOURCE, [{ ...entry(1), title: 'Developer 1 (Remote)' }], memory);

      expect(same).toMatchObject({ pagesRead: 0, ignoredURLs: [jobURL(1)], read: [] });
      expect(renamed).toMatchObject({ pagesRead: 1, ignoredURLs: [] });
      expect(crawler.fetchPage).toHaveBeenCalledTimes(1);
    });

    it.each([CrawlErrorCodeEnum.ROBOTS_DISALLOWED, CrawlErrorCodeEnum.FETCH_FAILED, CrawlErrorCodeEnum.FETCH_HTTP_ERROR])(
      'leaves a page that failed with %s for the next scan and warns once',
      async code => {
        const warn = vi.spyOn(Logger.prototype, 'warn');

        crawler.fetchPage.mockImplementation(url =>
          url === jobURL(1)
            ? Promise.reject(new CrawlError(code, 'jobs.example.com/jobs/1/'))
            : Promise.resolve(page(url, postingPage('Northwind')))
        );

        const listing = await subjectUnderTest.readPages(SOURCE, [entry(1), entry(2)], NO_MEMORY);

        expect(listing).toMatchObject({ pagesRead: 2, unread: 1, notPostings: [] });
        expect(listing.read.map(position => position.url)).toEqual([jobURL(2)]);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith({ message: 'Feed pages not read', source_id: 7, failed: 1, read: 1 });
      }
    );

    it('stops at a refusal of the site', async () => {
      const blocked = new CrawlError(CrawlErrorCodeEnum.SOURCE_BLOCKED, 'jobs.example.com: 429');

      crawler.fetchPage.mockRejectedValue(blocked);

      await expect(subjectUnderTest.readPages(SOURCE, [entry(1), entry(2)], NO_MEMORY)).rejects.toBe(blocked);
      expect(crawler.fetchPage).toHaveBeenCalledTimes(1);
    });

    it('passes on an error that is not a crawl error', async () => {
      crawler.fetchPage.mockRejectedValue(new Error('boom'));

      await expect(subjectUnderTest.readPages(SOURCE, [entry(1)], NO_MEMORY)).rejects.toThrow('boom');
    });
  });

  describe('classify', () => {
    const LISTING: IFeedListing = {
      entries: 5,
      pagesRead: 2,
      known: [{ ...storedVacancy(1) }],
      read: [readPosition(2), readPosition(3)],
      unread: 1,
      notPostings: [listingLink({ url: jobURL(4), text: 'Developer 4', context: '' })],
      ignoredURLs: [jobURL(5)],
      readLinks: [],
      rememberedURLs: []
    };

    it('lets the LLM read the titles of the new positions, keeps their company and place', async () => {
      const llmRead = new Date('2026-12-10T10:00:00Z');

      listingExtraction.classify.mockResolvedValue({
        positions: [
          {
            ...readPosition(2),
            company: 'Someone else',
            country: 'IL',
            roleFamily: RoleFamilyEnum.FULL_STACK,
            level: SeniorityLevelEnum.SENIOR,
            listingReadAt: llmRead
          }
        ],
        notPostings: []
      });

      const extraction = await subjectUnderTest.classify(SOURCE, LISTING);

      expect(listingExtraction.classify).toHaveBeenCalledWith(
        FEED_URL,
        [
          { url: jobURL(2), text: 'Backend Developer', context: 'Kyiv · UA' },
          { url: jobURL(3), text: 'Backend Developer', context: 'Kyiv · UA' }
        ],
        'Jobs',
        false
      );
      expect(extraction.positions[1]).toEqual({
        ...readPosition(2),
        roleFamily: 'full_stack',
        level: 'senior',
        listingReadAt: llmRead
      });
      expect(extraction.positions[2]).toMatchObject({ ...readPosition(3), roleFamily: null, level: null });
      expect(extraction.positions[2]?.listingReadAt).toBeInstanceOf(Date);
    });

    it('answers the extraction of the whole feed: known first, counts, remembered links', async () => {
      listingExtraction.classify.mockResolvedValue({ positions: [], notPostings: [] });

      const extraction = await subjectUnderTest.classify(SOURCE, LISTING);

      expect(extraction).toMatchObject({
        pages: 3,
        links: 5,
        reused: 1,
        unread: 1,
        gaps: [],
        notPostings: LISTING.notPostings,
        ignoredURLs: [jobURL(5)]
      });
      expect(extraction.positions.map(position => position.url)).toEqual([jobURL(1), jobURL(2), jobURL(3)]);
    });
  });
});
