import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RoleFamilyEnum, SeniorityLevelEnum, SourceFetchModeEnum, SourceStatusEnum, WorkModeEnum } from '@job-agent/shared';

import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import { ListingGapEnum } from '../enums/listing-gap.enum.js';
import type { IListedPosition } from '../interfaces/listed-position.interface.js';
import type { IListingExtraction } from '../interfaces/listing-extraction.interface.js';
import type { IListingLinks } from '../interfaces/listing-links.interface.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import type { IListingReadContext } from '../interfaces/listing-read-context.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { SourceRepository } from '../repositories/source.repository.js';
import { ListingExtractionService } from '../services/listing-extraction.service.js';
import { ListingMemoryService } from '../services/listing-memory.service.js';
import { ListingPagesService } from '../services/listing-pages.service.js';
import { CareerPageListingReader } from './career-page-listing.reader.js';

const SOURCE = {
  source_id: 1,
  source_name: 'Northwind',
  source_url: 'https://careers.example.com/jobs',
  source_fetch_mode: SourceFetchModeEnum.HTML,
  source_is_active: true,
  source_status: SourceStatusEnum.OK
} as SourceRowType;

const LISTING: IListingLinks = {
  url: SOURCE.source_url,
  pages: 2,
  candidates: [{ url: 'https://careers.example.com/jobs/1', text: 'Backend Developer', context: '' }],
  gaps: []
};

const RENDERED_LISTING: IListingLinks = { ...LISTING, pages: 1 };

const BACKEND: IListedPosition = {
  url: 'https://careers.example.com/jobs/1',
  title: 'Backend Developer',
  company: 'Northwind',
  country: 'IL',
  city: 'Haifa',
  workMode: WorkModeEnum.HYBRID,
  roleFamily: RoleFamilyEnum.BACKEND,
  level: SeniorityLevelEnum.SENIOR
};

const EMPTY: IListingExtraction = {
  pages: 1,
  links: 4,
  positions: [],
  reused: 0,
  ignoredURLs: [],
  notPostings: [],
  readLinks: [],
  rememberedURLs: [],
  gaps: []
};

const RENDERED_READ: IListingExtraction = { ...EMPTY, links: 9, positions: [BACKEND] };

const MEMORY: IListingMemory = {
  vacancies: new Map(),
  notPostings: new Map([['https://careers.example.com/about', 'a']]),
  staleNotPostings: new Map(),
  duplicates: new Map(),
  storedHashes: new Map()
};

/**
 * The context of a reading of a source
 *
 * @param {SourceRowType} source
 * @param {boolean} switchedOff What the source answers when asked whether it was switched off
 *
 * @returns {IListingReadContext}
 */
function contextOf(source: SourceRowType, switchedOff = false): IListingReadContext {
  return {
    source,
    request: { sourceId: source.source_id },
    profiles: [],
    hasOpenVacancies: false,
    isSwitchedOff: () => Promise.resolve(switchedOff)
  };
}

describe('CareerPageListingReader (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: CareerPageListingReader;
  let pages: DeepMocked<ListingPagesService>;
  let listing: DeepMocked<ListingExtractionService>;
  let memory: DeepMocked<ListingMemoryService>;
  let sources: DeepMocked<SourceRepository>;

  beforeEach(async () => {
    pages = createMock<ListingPagesService>();
    listing = createMock<ListingExtractionService>();
    memory = createMock<ListingMemoryService>();
    sources = createMock<SourceRepository>();
    pages.read.mockResolvedValue(LISTING);
    memory.findOne.mockResolvedValue(MEMORY);
    moduleFixture = await Test.createTestingModule({
      providers: [
        CareerPageListingReader,
        { provide: ListingPagesService, useValue: pages },
        { provide: ListingExtractionService, useValue: listing },
        { provide: ListingMemoryService, useValue: memory },
        { provide: SourceRepository, useValue: sources }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(CareerPageListingReader);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('reads plain and rendered pages and closes the vacancies a page no longer shows', () => {
    expect(subjectUnderTest.modes).toEqual(['html', 'rendered']);
    expect(subjectUnderTest.closesUnseen).toBe(true);
  });

  describe('fetch', () => {
    it.each([SourceFetchModeEnum.HTML, SourceFetchModeEnum.RENDERED])('fetches the pages of a %s source in its mode', async mode => {
      await expect(subjectUnderTest.fetch({ ...SOURCE, source_fetch_mode: mode })).resolves.toBe(LISTING);
      expect(pages.read).toHaveBeenCalledWith(SOURCE.source_url, mode);
    });

    it('passes a crawl error on', async () => {
      const blocked = new CrawlError(CrawlErrorCodeEnum.SOURCE_BLOCKED, 'careers.example.com');

      pages.read.mockRejectedValue(blocked);

      await expect(subjectUnderTest.fetch(SOURCE)).rejects.toBe(blocked);
    });
  });

  describe('read', () => {
    it('lets the LLM pick the postings with what earlier scans read of the links', async () => {
      listing.extract.mockResolvedValue({ ...EMPTY, positions: [BACKEND] });

      await expect(subjectUnderTest.read(contextOf(SOURCE), LISTING)).resolves.toMatchObject({ positions: [BACKEND] });
      expect(memory.findOne).toHaveBeenCalledWith(1, ['https://careers.example.com/jobs/1']);
      expect(listing.extract).toHaveBeenCalledWith(LISTING, 'Northwind', MEMORY, false);
      expect(pages.read).not.toHaveBeenCalled();
    });

    it('passes an LLM failure of the plain HTML reading on', async () => {
      listing.extract.mockRejectedValue(new Error('LLM_OUTPUT_SCHEMA_INVALID: positions'));

      await expect(subjectUnderTest.read(contextOf(SOURCE), LISTING)).rejects.toThrow('LLM_OUTPUT_SCHEMA_INVALID');
    });
  });

  describe('read — a page whose list its scripts draw', () => {
    it('reads a plain HTML page with no posting once in the browser and switches the source when postings show there', async () => {
      const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      pages.read.mockResolvedValue(RENDERED_LISTING);
      listing.extract.mockResolvedValueOnce(EMPTY).mockResolvedValueOnce(RENDERED_READ);

      const read = await subjectUnderTest.read(contextOf(SOURCE), LISTING);

      expect(pages.read).toHaveBeenCalledWith(SOURCE.source_url, 'rendered');
      expect(listing.extract).toHaveBeenLastCalledWith(RENDERED_LISTING, 'Northwind', MEMORY, false);
      expect(sources.setFetchMode).toHaveBeenCalledWith(1, 'rendered');
      expect(logSpy).toHaveBeenCalledWith({
        message: 'Source fetch mode switched',
        source_id: 1,
        from: 'html',
        to: 'rendered',
        positions: 1
      });
      expect(read).toBe(RENDERED_READ);
    });

    it('keeps a page with no posting in the browser either as plain HTML, with the links of both readings', async () => {
      const about = { url: 'https://careers.example.com/about', hash: 'a'.repeat(64) };
      const team = { url: 'https://careers.example.com/team', hash: 't'.repeat(64) };
      const blog = 'https://careers.example.com/blog';

      vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
      pages.read.mockResolvedValue(RENDERED_LISTING);
      listing.extract.mockResolvedValueOnce({ ...EMPTY, notPostings: [about], ignoredURLs: [blog] }).mockResolvedValueOnce({
        ...EMPTY,
        links: 6,
        notPostings: [about, team],
        ignoredURLs: [blog],
        gaps: [ListingGapEnum.SCROLL_LIMIT]
      });

      await expect(subjectUnderTest.read(contextOf(SOURCE), LISTING)).resolves.toEqual({
        ...EMPTY,
        notPostings: [about, team],
        ignoredURLs: [blog],
        gaps: ['scroll_limit']
      });
      expect(sources.setFetchMode).not.toHaveBeenCalled();
    });

    it('tells the extraction whether the source has open vacancies', async () => {
      listing.extract.mockResolvedValue({ ...EMPTY, positions: [BACKEND] });

      await subjectUnderTest.read({ ...contextOf(SOURCE), hasOpenVacancies: true }, LISTING);

      expect(listing.extract).toHaveBeenCalledWith(LISTING, 'Northwind', MEMORY, true);
    });

    it('keeps the plain HTML reading when the browser fails, and warns', async () => {
      const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      pages.read.mockRejectedValue(new Error('browserType.launch: Executable does not exist'));
      listing.extract.mockResolvedValue(EMPTY);

      await expect(subjectUnderTest.read(contextOf(SOURCE), LISTING)).resolves.toBe(EMPTY);
      expect(sources.setFetchMode).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith({
        message: 'Rendered page not read',
        source_id: 1,
        reason: 'browserType.launch: Executable does not exist'
      });
    });

    it('does not open the browser for a source switched off while its page was read', async () => {
      listing.extract.mockResolvedValue(EMPTY);

      await expect(subjectUnderTest.read(contextOf(SOURCE, true), LISTING)).resolves.toBe(EMPTY);
      expect(pages.read).not.toHaveBeenCalled();
    });

    it.each([
      ['a plain HTML page that shows its postings', SourceFetchModeEnum.HTML, [BACKEND]],
      ['a rendered page with no posting', SourceFetchModeEnum.RENDERED, []]
    ])('never opens %s in the browser again', async (_case, mode, positions) => {
      listing.extract.mockResolvedValue({ ...EMPTY, positions });

      await subjectUnderTest.read(contextOf({ ...SOURCE, source_fetch_mode: mode }), LISTING);

      expect(pages.read).not.toHaveBeenCalled();
      expect(sources.setFetchMode).not.toHaveBeenCalled();
    });
  });
});
