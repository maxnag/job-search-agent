import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ATSKindEnum, ATSRegionEnum, SourceFetchModeEnum, WorkModeEnum } from '@job-agent/shared';

import type { IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import { CrawlerService } from '../../crawler/services/crawler.service.js';
import { SourceRegistrationErrorCodeEnum } from '../enums/source-registration-error-code.enum.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { SourceRepository } from '../repositories/source.repository.js';
import { ATSListingService } from './a-t-s-listing.service.js';
import { ProfilePreferencesService } from './profile-preferences.service.js';
import { SourceRegistrationService } from './source-registration.service.js';

const BOARD_URL = 'https://jobs.lever.co/Contoso';

/**
 * A position of a board
 *
 * @param {string | null} country
 *
 * @returns {IATSPosition}
 */
function position(country: string | null): IATSPosition {
  return {
    externalId: '1',
    url: `${BOARD_URL}/1`,
    title: 'Backend Engineer',
    country,
    city: null,
    workMode: WorkModeEnum.HYBRID,
    location: null,
    department: null
  };
}

/**
 * A stored source
 *
 * @param {Partial<SourceRowType>} changes
 *
 * @returns {SourceRowType}
 */
function source(changes: Partial<SourceRowType> = {}): SourceRowType {
  return { source_id: 8, source_url: BOARD_URL, source_name: 'Contoso', ...changes } as SourceRowType;
}

describe('SourceRegistrationService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: SourceRegistrationService;
  let listings: DeepMocked<ATSListingService>;
  let crawler: DeepMocked<CrawlerService>;
  let preferences: DeepMocked<ProfilePreferencesService>;
  let sources: DeepMocked<SourceRepository>;

  beforeEach(async () => {
    listings = createMock<ATSListingService>();
    crawler = createMock<CrawlerService>();
    preferences = createMock<ProfilePreferencesService>();
    sources = createMock<SourceRepository>();
    listings.fetchBoard.mockResolvedValue({ company: 'Contoso Ltd', positions: [position('IL'), position(null), position('US')] });
    listings.countPassing.mockReturnValue(1);
    preferences.findAll.mockResolvedValue([]);
    crawler.fetchPage.mockResolvedValue({ url: 'https://northwind.example/careers', status: 200, headers: {}, html: '' });
    sources.findByURL.mockResolvedValue(undefined);
    sources.findAll.mockResolvedValue([]);
    sources.create.mockImplementation(values =>
      Promise.resolve(source({ source_url: values.source_url, source_name: values.source_name }))
    );
    moduleFixture = await Test.createTestingModule({
      providers: [
        SourceRegistrationService,
        { provide: ATSListingService, useValue: listings },
        { provide: CrawlerService, useValue: crawler },
        { provide: ProfilePreferencesService, useValue: preferences },
        { provide: SourceRepository, useValue: sources }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(SourceRegistrationService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('add — a board of an applicant tracking system', () => {
    it('reads the board and adds it by its canonical link with the company the system names', async () => {
      const result = await subjectUnderTest.add({ url: `${BOARD_URL}/1c2d3e4f?lever-source=feed` });

      expect(listings.fetchBoard).toHaveBeenCalledWith({ kind: ATSKindEnum.LEVER, board: 'Contoso', region: ATSRegionEnum.MAIN });
      expect(listings.countPassing).toHaveBeenCalledWith(expect.objectContaining({ company: 'Contoso Ltd' }), 'Contoso Ltd', []);
      expect(sources.create).toHaveBeenCalledWith({
        source_url: BOARD_URL,
        source_name: 'Contoso Ltd',
        source_fetch_mode: SourceFetchModeEnum.ATS
      });
      expect(result.source.source_url).toBe(BOARD_URL);
      expect(result).toMatchObject({
        created: true,
        board: { kind: ATSKindEnum.LEVER, board: 'Contoso', region: ATSRegionEnum.MAIN },
        positions: 3,
        passing: 1,
        located: 2
      });
    });

    it('prefers the name given by the owner', async () => {
      await subjectUnderTest.add({ url: BOARD_URL, name: ' Contoso Israel ' });

      expect(sources.create).toHaveBeenCalledWith(expect.objectContaining({ source_name: 'Contoso Israel' }));
    });

    it('names the source after the board when nothing else names it', async () => {
      listings.fetchBoard.mockResolvedValue({ company: '  ', positions: [] });

      const result = await subjectUnderTest.add({ url: BOARD_URL, name: ' ' });

      expect(sources.create).toHaveBeenCalledWith(expect.objectContaining({ source_name: 'Contoso' }));
      expect(result).toEqual(expect.objectContaining({ positions: 0, located: 0 }));
    });

    it('returns the source that already has the board, without reading it', async () => {
      const existing = source();

      sources.findByURL.mockResolvedValue(existing);

      await expect(subjectUnderTest.add({ url: `${BOARD_URL}/1` })).resolves.toEqual({
        source: existing,
        created: false,
        board: { kind: ATSKindEnum.LEVER, board: 'Contoso', region: ATSRegionEnum.MAIN }
      });
      expect(listings.fetchBoard).not.toHaveBeenCalled();
      expect(sources.create).not.toHaveBeenCalled();
    });

    it.each([
      ['not fetched', new CrawlError(CrawlErrorCodeEnum.FETCH_HTTP_ERROR, 'HTTP 404')],
      ['of an unknown shape', new Error('ATS_RESPONSE_INVALID: no jobs')]
    ])('throws SOURCE_BOARD_UNREADABLE for a board %s, adding nothing', async (_case, cause) => {
      listings.fetchBoard.mockRejectedValue(cause);

      await expect(subjectUnderTest.add({ url: BOARD_URL })).rejects.toMatchObject({
        code: SourceRegistrationErrorCodeEnum.SOURCE_BOARD_UNREADABLE,
        cause
      });
      expect(sources.create).not.toHaveBeenCalled();
    });

    it('never asks for the page of a board', async () => {
      await subjectUnderTest.add({ url: BOARD_URL });

      expect(crawler.fetchPage).not.toHaveBeenCalled();
    });

    it('passes on any other failure of the board', async () => {
      listings.fetchBoard.mockRejectedValue(new Error('bug'));

      await expect(subjectUnderTest.add({ url: BOARD_URL })).rejects.toThrow('bug');
      expect(sources.create).not.toHaveBeenCalled();
    });
  });

  describe('add — an RSS or Atom feed', () => {
    const FEED_URL = 'https://jobs.example.com/rss/?keyword=node';
    const ITEMS =
      '<item><title>Backend Developer</title><link>https://jobs.example.com/jobs/1/</link></item>' +
      '<item><title>QA Engineer</title><link>https://jobs.example.com/jobs/2/</link></item>';

    it('adds a link that answers an RSS feed as a feed with the number of its entries', async () => {
      crawler.fetchPage.mockResolvedValue({
        url: FEED_URL,
        status: 200,
        headers: {},
        html: `<rss version="2.0"><channel>${ITEMS}</channel></rss>`
      });

      const result = await subjectUnderTest.add({ url: FEED_URL, name: 'Jobs' });

      expect(sources.create).toHaveBeenCalledWith({ source_url: FEED_URL, source_name: 'Jobs', source_fetch_mode: 'feed' });
      expect(result).toMatchObject({ created: true, entries: 2 });
      expect(result.looksLikePosting).toBeUndefined();
    });

    it('adds an Atom feed the same way', async () => {
      crawler.fetchPage.mockResolvedValue({
        url: FEED_URL,
        status: 200,
        headers: {},
        html: '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Backend Developer</title><link href="/jobs/1/"/></entry></feed>'
      });

      await expect(subjectUnderTest.add({ url: FEED_URL })).resolves.toMatchObject({ created: true, entries: 1 });
      expect(sources.create).toHaveBeenCalledWith(expect.objectContaining({ source_name: 'jobs.example.com', source_fetch_mode: 'feed' }));
    });

    it('throws SOURCE_PAGE_UNREADABLE for a feed without entries, adding nothing', async () => {
      crawler.fetchPage.mockResolvedValue({
        url: FEED_URL,
        status: 200,
        headers: {},
        html: '<rss version="2.0"><channel></channel></rss>'
      });

      await expect(subjectUnderTest.add({ url: FEED_URL })).rejects.toMatchObject({
        code: SourceRegistrationErrorCodeEnum.SOURCE_PAGE_UNREADABLE,
        detail: 'the feed has no entries'
      });
      expect(sources.create).not.toHaveBeenCalled();
    });

    it('gives no entries for a feed that was already a source', async () => {
      crawler.fetchPage.mockResolvedValue({
        url: FEED_URL,
        status: 200,
        headers: {},
        html: `<rss version="2.0"><channel>${ITEMS}</channel></rss>`
      });
      sources.create.mockResolvedValue(undefined);
      sources.findByURL.mockResolvedValueOnce(undefined).mockResolvedValueOnce(source({ source_url: FEED_URL }));

      const result = await subjectUnderTest.add({ url: FEED_URL });

      expect(result.created).toBe(false);
      expect(result.entries).toBeUndefined();
    });
  });

  describe('add — a career page', () => {
    it('adds a career page as html, named after its host without www', async () => {
      const result = await subjectUnderTest.add({ url: 'https://www.northwind.example/careers' });

      expect(sources.create).toHaveBeenCalledWith({
        source_url: 'https://www.northwind.example/careers',
        source_name: 'northwind.example',
        source_fetch_mode: SourceFetchModeEnum.HTML
      });
      expect(result.created).toBe(true);
      expect(result.board).toBeUndefined();
    });

    it('names the similar sources and an address that looks like one vacancy', async () => {
      const other = source({ source_id: 2, source_url: 'https://northwind.example/careers', source_name: 'Northwind' });

      sources.findAll.mockResolvedValue([other]);

      await expect(subjectUnderTest.add({ url: 'https://northwind.example/jobs/123' })).resolves.toMatchObject({
        created: true,
        similar: [other],
        looksLikePosting: true
      });
    });

    it.each([
      [
        'an error status',
        new CrawlError(CrawlErrorCodeEnum.FETCH_HTTP_ERROR, 'h/p: HTTP 404'),
        'the page answered with an error (HTTP 404)'
      ],
      ['no answer', new CrawlError(CrawlErrorCodeEnum.FETCH_FAILED, 'h (html): fetch failed'), 'the site did not answer'],
      ['a refusal', new CrawlError(CrawlErrorCodeEnum.SOURCE_BLOCKED, 'h: HTTP 403'), 'the site refused the crawler (HTTP 403)'],
      ['robots.txt', new CrawlError(CrawlErrorCodeEnum.ROBOTS_DISALLOWED, 'h/p'), 'robots.txt of the site forbids the page'],
      ['a private address', new CrawlError(CrawlErrorCodeEnum.PRIVATE_ADDRESS, 'h'), 'the link leads to a private address']
    ])('throws SOURCE_PAGE_UNREADABLE for %s, adding nothing', async (_case, cause, detail) => {
      crawler.fetchPage.mockRejectedValue(cause);

      await expect(subjectUnderTest.add({ url: 'https://northwind.example/careers' })).rejects.toMatchObject({
        code: SourceRegistrationErrorCodeEnum.SOURCE_PAGE_UNREADABLE,
        detail,
        cause
      });
      expect(sources.create).not.toHaveBeenCalled();
    });

    it('throws SOURCE_PAGE_UNREADABLE for a status other than 200', async () => {
      crawler.fetchPage.mockResolvedValue({ url: 'https://northwind.example/careers', status: 204, headers: {}, html: '' });

      await expect(subjectUnderTest.add({ url: 'https://northwind.example/careers' })).rejects.toMatchObject({
        detail: 'the page answered HTTP 204 instead of 200'
      });
      expect(sources.create).not.toHaveBeenCalled();
    });

    it('passes on a failure that is not of the crawl', async () => {
      crawler.fetchPage.mockRejectedValue(new Error('bug'));

      await expect(subjectUnderTest.add({ url: 'https://northwind.example/careers' })).rejects.toThrow('bug');
    });

    it('returns the source that already has the link, without a request', async () => {
      const existing = source({ source_id: 2, source_url: 'https://northwind.example/careers' });

      sources.findByURL.mockResolvedValue(existing);

      await expect(subjectUnderTest.add({ url: 'https://northwind.example/careers' })).resolves.toEqual({
        source: existing,
        created: false
      });
      expect(crawler.fetchPage).not.toHaveBeenCalled();
    });

    it('returns the source that won the link meanwhile', async () => {
      const existing = source({ source_id: 2, source_url: 'https://northwind.example/careers' });

      sources.create.mockResolvedValue(undefined);
      sources.findByURL.mockResolvedValueOnce(undefined).mockResolvedValue(existing);

      await expect(subjectUnderTest.add({ url: 'https://northwind.example/careers', name: 'Northwind' })).resolves.toEqual({
        source: existing,
        created: false
      });
    });

    it('throws SOURCE_NOT_FOUND when the source neither is created nor exists', async () => {
      sources.create.mockResolvedValue(undefined);

      await expect(subjectUnderTest.add({ url: 'https://northwind.example/careers' })).rejects.toThrow('SOURCE_NOT_FOUND');
    });

    it.each(['ftp://northwind.example/jobs', 'northwind careers'])('throws SOURCE_URL_INVALID for %j', async url => {
      await expect(subjectUnderTest.add({ url })).rejects.toThrow('SOURCE_URL_INVALID');
      expect(sources.create).not.toHaveBeenCalled();
    });
  });
});
