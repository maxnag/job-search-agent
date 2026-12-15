import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SourceFetchModeEnum } from '@job-agent/shared';

import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import type { IFeedListing } from '../interfaces/feed-listing.interface.js';
import type { IListingExtraction } from '../interfaces/listing-extraction.interface.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { FeedListingService } from '../services/feed-listing.service.js';
import { ListingMemoryService } from '../services/listing-memory.service.js';
import { FeedListingReader } from './feed-listing.reader.js';

const SOURCE = {
  source_id: 7,
  source_name: 'Jobs',
  source_url: 'https://jobs.example.com/rss/',
  source_fetch_mode: SourceFetchModeEnum.FEED
} as SourceRowType;

const ENTRIES = [
  { url: 'https://jobs.example.com/jobs/1/', title: 'Developer 1', publishedAt: null },
  { url: 'https://jobs.example.com/jobs/2/', title: 'Developer 2', publishedAt: null }
];

const MEMORY: IListingMemory = {
  vacancies: new Map(),
  notPostings: new Map(),
  staleNotPostings: new Map(),
  duplicates: new Map(),
  storedHashes: new Map()
};

const FEED: IFeedListing = {
  entries: 2,
  pagesRead: 2,
  known: [],
  read: [],
  unread: 0,
  notPostings: [],
  ignoredURLs: [],
  readLinks: [],
  rememberedURLs: []
};

const EXTRACTION: IListingExtraction = {
  pages: 3,
  links: 2,
  positions: [],
  reused: 0,
  ignoredURLs: [],
  notPostings: [],
  readLinks: [],
  rememberedURLs: [],
  gaps: []
};

describe('FeedListingReader (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: FeedListingReader;
  let feedListing: DeepMocked<FeedListingService>;
  let memory: DeepMocked<ListingMemoryService>;

  beforeEach(async () => {
    feedListing = createMock<FeedListingService>();
    memory = createMock<ListingMemoryService>();
    feedListing.fetchEntries.mockResolvedValue(ENTRIES);
    feedListing.readPages.mockResolvedValue(FEED);
    memory.findOne.mockResolvedValue(MEMORY);
    moduleFixture = await Test.createTestingModule({
      providers: [
        FeedListingReader,
        { provide: FeedListingService, useValue: feedListing },
        { provide: ListingMemoryService, useValue: memory }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(FeedListingReader);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('reads the feeds and never closes a vacancy gone from one — a feed shows only its latest entries', () => {
    expect(subjectUnderTest.modes).toEqual(['feed']);
    expect(subjectUnderTest.closesUnseen).toBe(false);
  });

  describe('fetch', () => {
    it('fetches the entries, then reads the pages of the new ones with what earlier scans read of them', async () => {
      await expect(subjectUnderTest.fetch(SOURCE)).resolves.toBe(FEED);
      expect(memory.findOne).toHaveBeenCalledWith(7, ['https://jobs.example.com/jobs/1/', 'https://jobs.example.com/jobs/2/']);
      expect(feedListing.readPages).toHaveBeenCalledWith(SOURCE, ENTRIES, MEMORY);
    });

    it('passes a refusal of the site on a page on', async () => {
      const blocked = new CrawlError(CrawlErrorCodeEnum.SOURCE_BLOCKED, 'jobs.example.com: 429');

      feedListing.readPages.mockRejectedValue(blocked);

      await expect(subjectUnderTest.fetch(SOURCE)).rejects.toBe(blocked);
    });

    it('reads no page when the source answers no feed', async () => {
      feedListing.fetchEntries.mockRejectedValue(new Error('FEED_INVALID: source 7 answered no RSS or Atom feed'));

      await expect(subjectUnderTest.fetch(SOURCE)).rejects.toThrow('FEED_INVALID');
      expect(feedListing.readPages).not.toHaveBeenCalled();
    });
  });

  describe('read', () => {
    it('lets the LLM read the titles of the fetched feed', async () => {
      feedListing.classify.mockResolvedValue(EXTRACTION);

      const context = {
        source: SOURCE,
        request: { sourceId: 7 },
        profiles: [],
        hasOpenVacancies: false,
        isSwitchedOff: () => Promise.resolve(false)
      };

      await expect(subjectUnderTest.read(context, FEED)).resolves.toBe(EXTRACTION);
      expect(feedListing.classify).toHaveBeenCalledWith(SOURCE, FEED);
    });
  });
});
