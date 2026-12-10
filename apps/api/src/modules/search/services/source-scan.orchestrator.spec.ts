import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { getQueueToken } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  JobNameEnum,
  QueueNameEnum,
  RoleFamilyEnum,
  SeniorityLevelEnum,
  SourceFetchModeEnum,
  SourceStatusEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { createRequestContextMock } from '../../../../test/request-context.mock.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import { RequestContextService } from '../../logging/services/request-context.service.js';
import type { VacancyRowType } from '../../vacancies/interfaces/vacancy-row.interface.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { ListingGapEnum } from '../enums/listing-gap.enum.js';
import { SourceScanOutcomeEnum } from '../enums/source-scan-outcome.enum.js';
import type { IFeedListing } from '../interfaces/feed-listing.interface.js';
import type { IListedPosition } from '../interfaces/listed-position.interface.js';
import type { IListingLinks } from '../interfaces/listing-links.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { ListingLinkRepository } from '../repositories/listing-link.repository.js';
import { SourceRepository } from '../repositories/source.repository.js';
import { ATSListingService } from './a-t-s-listing.service.js';
import { FeedListingService } from './feed-listing.service.js';
import { ListingExtractionService } from './listing-extraction.service.js';
import { ListingPagesService } from './listing-pages.service.js';
import { ProfilePreferencesService } from './profile-preferences.service.js';
import { SourceScanOrchestrator } from './source-scan.orchestrator.js';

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

const QA: IListedPosition = { ...BACKEND, url: 'https://careers.example.com/jobs/2', title: 'QA Engineer', roleFamily: RoleFamilyEnum.QA };

describe('SourceScanOrchestrator (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: SourceScanOrchestrator;
  let pages: DeepMocked<ListingPagesService>;
  let listing: DeepMocked<ListingExtractionService>;
  let preferences: DeepMocked<ProfilePreferencesService>;
  let events: DeepMocked<PipelineEventsService>;
  let sources: DeepMocked<SourceRepository>;
  let vacancies: DeepMocked<VacancyRepository>;
  let listingLinks: DeepMocked<ListingLinkRepository>;
  let queue: DeepMocked<Queue>;
  let atsListing: DeepMocked<ATSListingService>;
  let feedListing: DeepMocked<FeedListingService>;

  beforeEach(async () => {
    pages = createMock<ListingPagesService>();
    listing = createMock<ListingExtractionService>();
    preferences = createMock<ProfilePreferencesService>();
    events = createMock<PipelineEventsService>();
    sources = createMock<SourceRepository>();
    vacancies = createMock<VacancyRepository>();
    listingLinks = createMock<ListingLinkRepository>();
    queue = createMock<Queue>();
    atsListing = createMock<ATSListingService>();
    feedListing = createMock<FeedListingService>();
    sources.findOne.mockResolvedValue(SOURCE);
    pages.read.mockResolvedValue(LISTING);
    listing.extract.mockResolvedValue({
      pages: 2,
      links: 3,
      positions: [BACKEND, QA],
      reused: 0,
      ignoredURLs: [],
      notPostings: [],
      gaps: []
    });
    preferences.findAll.mockResolvedValue([
      { name: 'developer', preferences: { role_families: [RoleFamilyEnum.BACKEND], places: [], excluded_companies: [] } }
    ]);
    vacancies.findKnown.mockResolvedValue([]);
    vacancies.findOpenBySource.mockResolvedValue([]);
    vacancies.findListedBySource.mockResolvedValue([]);
    listingLinks.findBySource.mockResolvedValue([]);
    vacancies.applyScan.mockResolvedValue({
      created: [
        { vacancyId: 10, stage: VacancyStageEnum.LISTED },
        { vacancyId: 11, stage: VacancyStageEnum.SKIPPED }
      ],
      updated: [],
      closedIds: []
    });
    moduleFixture = await Test.createTestingModule({
      providers: [
        { provide: RequestContextService, useValue: createRequestContextMock() },
        SourceScanOrchestrator,
        { provide: ListingPagesService, useValue: pages },
        { provide: ListingExtractionService, useValue: listing },
        { provide: ATSListingService, useValue: atsListing },
        { provide: FeedListingService, useValue: feedListing },
        { provide: ProfilePreferencesService, useValue: preferences },
        { provide: PipelineEventsService, useValue: events },
        { provide: SourceRepository, useValue: sources },
        { provide: VacancyRepository, useValue: vacancies },
        { provide: ListingLinkRepository, useValue: listingLinks },
        { provide: getQueueToken(QueueNameEnum.SEARCH), useValue: queue },
        {
          provide: ConfigService,
          useValue: createConfigMock({ SEARCH_JITTER_MINUTES: 10, VACANCY_RECHECK_HOURS: 24, LISTING_LINK_FORGET_DAYS: 7 })
        }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(SourceScanOrchestrator);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('queueScans', () => {
    it('queues one deduplicated scan per scannable source, each with a jitter within the window', async () => {
      sources.findScannable.mockResolvedValue([SOURCE, { ...SOURCE, source_id: 2 }]);

      await expect(subjectUnderTest.queueScans()).resolves.toBe(2);

      for (const [index, sourceId] of [1, 2].entries()) {
        const [name, data, options] = queue.add.mock.calls[index] ?? [];

        expect([name, data]).toEqual([JobNameEnum.SCAN_SOURCE, { source_id: sourceId }]);
        expect(options?.deduplication).toEqual({ id: `${JobNameEnum.SCAN_SOURCE}:${sourceId}` });
        expect(options?.delay).toBeGreaterThanOrEqual(0);
        expect(options?.delay).toBeLessThanOrEqual(600_000);
      }
    });

    it('queues nothing without scannable sources', async () => {
      sources.findScannable.mockResolvedValue([]);

      await expect(subjectUnderTest.queueScans()).resolves.toBe(0);
      expect(queue.add).not.toHaveBeenCalled();
    });
  });

  describe('queueScan', () => {
    it('carries the request id of the chain on to the scan job', async () => {
      const requestContext = moduleFixture.get<DeepMocked<RequestContextService>>(RequestContextService);

      requestContext.jobData.mockImplementation(data => ({ ...data, request_id: 'chain-of-the-owner' }));

      await subjectUnderTest.queueScan(7);

      expect(queue.add).toHaveBeenCalledWith(
        JobNameEnum.SCAN_SOURCE,
        { source_id: 7, request_id: 'chain-of-the-owner' },
        expect.any(Object)
      );
    });

    it('queues the scan of one source now, deduplicated', async () => {
      await subjectUnderTest.queueScan(7);

      expect(queue.add).toHaveBeenCalledWith(
        JobNameEnum.SCAN_SOURCE,
        { source_id: 7 },
        { deduplication: { id: `${JobNameEnum.SCAN_SOURCE}:7` } }
      );
    });
  });

  describe('scan — a board of an applicant tracking system', () => {
    const ATS_SOURCE = { ...SOURCE, source_url: 'https://job-boards.greenhouse.io/northwind', source_fetch_mode: SourceFetchModeEnum.ATS };
    const BOARD = { company: 'Northwind', positions: [] };

    beforeEach(() => {
      sources.findOne.mockResolvedValue(ATS_SOURCE);
      atsListing.fetch.mockResolvedValue(BOARD);
      atsListing.classify.mockResolvedValue({
        pages: 1,
        links: 2,
        positions: [BACKEND, QA],
        reused: 0,
        ignoredURLs: [],
        notPostings: [],
        gaps: []
      });
    });

    it('reads the board through its API, classifies it with the profiles and writes the plan — no page is fetched', async () => {
      await expect(subjectUnderTest.scan({ sourceId: 1 })).resolves.toMatchObject({
        outcome: SourceScanOutcomeEnum.SCANNED,
        pages: 1,
        links: 2,
        positions: 2
      });

      expect(atsListing.fetch).toHaveBeenCalledWith(ATS_SOURCE);
      expect(atsListing.classify).toHaveBeenCalledWith(ATS_SOURCE, BOARD, [expect.objectContaining({ name: 'developer' })], {
        vacancies: new Map(),
        notPostings: new Map(),
        staleNotPostings: new Map()
      });
      expect(pages.read).not.toHaveBeenCalled();
      expect(listing.extract).not.toHaveBeenCalled();
      expect(sources.markScanned).toHaveBeenCalledWith(1);
    });

    it('stops the source when the system refuses the crawler, and tells the owner', async () => {
      atsListing.fetch.mockRejectedValue(new CrawlError(CrawlErrorCodeEnum.SOURCE_BLOCKED, 'boards-api.greenhouse.io'));

      await expect(subjectUnderTest.scan({ sourceId: 1 })).resolves.toMatchObject({ outcome: SourceScanOutcomeEnum.BLOCKED });
      expect(sources.markFailed).toHaveBeenCalledWith(
        1,
        `${CrawlErrorCodeEnum.SOURCE_BLOCKED}: boards-api.greenhouse.io`,
        SourceStatusEnum.BLOCKED
      );
      expect(events.sourceBlocked).toHaveBeenCalledWith(1);
      expect(atsListing.classify).not.toHaveBeenCalled();
    });

    it.each(['ATS_RESPONSE_INVALID: Greenhouse board northwind does not match the schema', 'SOURCE_URL_NOT_ATS: source 1'])(
      'records %j as the failure of the source and passes it on',
      async message => {
        atsListing.fetch.mockRejectedValue(new Error(message));

        await expect(subjectUnderTest.scan({ sourceId: 1 })).rejects.toThrow(message);
        expect(sources.markFailed).toHaveBeenCalledWith(1, message);
        expect(events.sourceBlocked).not.toHaveBeenCalled();
      }
    );
  });

  describe('scan — an RSS or Atom feed', () => {
    const FEED_SOURCE = { ...SOURCE, source_url: 'https://jobs.example.com/rss/', source_fetch_mode: SourceFetchModeEnum.FEED };
    const ENTRIES = [{ url: BACKEND.url, title: 'Backend Developer', publishedAt: null }];
    const FEED: IFeedListing = { entries: 1, pagesRead: 1, known: [], read: [BACKEND], unread: 3, notPostings: [], ignoredURLs: [] };

    beforeEach(() => {
      sources.findOne.mockResolvedValue(FEED_SOURCE);
      feedListing.fetchEntries.mockResolvedValue(ENTRIES);
      feedListing.readPages.mockResolvedValue(FEED);
      feedListing.classify.mockResolvedValue({
        pages: 2,
        links: 1,
        positions: [BACKEND, QA],
        reused: 0,
        ignoredURLs: [],
        notPostings: [],
        gaps: [],
        unread: 3
      });
    });

    it('reads the entries with their memory, then the pages, classifies them and reports the entries left', async () => {
      vacancies.findListedBySource.mockResolvedValue([]);

      await expect(subjectUnderTest.scan({ sourceId: 1 })).resolves.toMatchObject({
        outcome: 'scanned',
        pages: 2,
        links: 1,
        positions: 2,
        unread: 3
      });

      expect(vacancies.findListedBySource).toHaveBeenCalledWith(1, [BACKEND.url]);
      expect(feedListing.readPages).toHaveBeenCalledWith(FEED_SOURCE, ENTRIES, {
        vacancies: new Map(),
        notPostings: new Map(),
        staleNotPostings: new Map()
      });
      expect(feedListing.classify).toHaveBeenCalledWith(FEED_SOURCE, FEED);
      expect(pages.read).not.toHaveBeenCalled();
      expect(listing.extract).not.toHaveBeenCalled();
    });

    it('closes nothing: a feed shows only its latest entries', async () => {
      await subjectUnderTest.scan({ sourceId: 1 });

      const [plan] = vacancies.applyScan.mock.calls[0] ?? [];

      expect(vacancies.findOpenBySource).not.toHaveBeenCalled();
      expect(plan?.closeIds).toEqual([]);
    });

    it('stops the source when the site refuses the crawler on a page, and tells the owner', async () => {
      feedListing.readPages.mockRejectedValue(new CrawlError(CrawlErrorCodeEnum.SOURCE_BLOCKED, 'jobs.example.com: 429'));

      await expect(subjectUnderTest.scan({ sourceId: 1 })).resolves.toMatchObject({ outcome: 'blocked' });
      expect(sources.markFailed).toHaveBeenCalledWith(1, 'SOURCE_BLOCKED: jobs.example.com: 429', 'blocked');
      expect(events.sourceBlocked).toHaveBeenCalledWith(1);
      expect(feedListing.classify).not.toHaveBeenCalled();
    });

    it('records FEED_INVALID as the failure of the source and passes it on', async () => {
      feedListing.fetchEntries.mockRejectedValue(new Error('FEED_INVALID: source 1 answered no RSS or Atom feed'));

      await expect(subjectUnderTest.scan({ sourceId: 1 })).rejects.toThrow('FEED_INVALID');
      expect(sources.markFailed).toHaveBeenCalledWith(1, 'FEED_INVALID: source 1 answered no RSS or Atom feed');
    });
  });

  describe('scan', () => {
    it('fetches the listing, screens the positions by the profiles, writes the plan and queues the listed ones', async () => {
      const summary = await subjectUnderTest.scan({ sourceId: 1 });

      expect(pages.read).toHaveBeenCalledWith(SOURCE.source_url, SourceFetchModeEnum.HTML);
      expect(listing.extract).toHaveBeenCalledWith(LISTING, 'Northwind', {
        vacancies: new Map(),
        notPostings: new Map(),
        staleNotPostings: new Map()
      });
      expect(vacancies.findKnown).toHaveBeenCalledWith([BACKEND.url, QA.url], ['northwind|backend developer', 'northwind|qa engineer']);

      const [plan] = vacancies.applyScan.mock.calls[0] ?? [];

      expect(plan?.inserts.map(insert => [insert.vacancy_title, insert.vacancy_stage, insert.vacancy_skip_reason])).toEqual([
        ['Backend Developer', VacancyStageEnum.LISTED, null],
        ['QA Engineer', VacancyStageEnum.SKIPPED, 'role qa is not searched']
      ]);
      expect(events.queueExtraction).toHaveBeenCalledWith([10], { sourceId: 1, force: undefined });
      expect(events.vacanciesClosed).toHaveBeenCalledWith([]);
      expect(sources.markScanned).toHaveBeenCalledWith(1);
      expect(summary).toEqual({
        sourceId: 1,
        outcome: SourceScanOutcomeEnum.SCANNED,
        pages: 2,
        links: 3,
        positions: 2,
        reused: 0,
        ignored: 0,
        created: 2,
        skipped: 1,
        closed: 0,
        queued: 1,
        unread: 0,
        gaps: []
      });
    });

    it('queues extracted vacancies due for a recheck and reports the closed ones', async () => {
      const stale = {
        vacancy_id: 5,
        vacancy_url: BACKEND.url,
        vacancy_dedup_key: 'northwind|backend developer',
        vacancy_stage: VacancyStageEnum.EXTRACTED,
        vacancy_data: { title: 'Backend Developer' },
        vacancy_checked_at: new Date('2020-01-01')
      } as unknown as VacancyRowType;

      vacancies.findKnown.mockResolvedValue([stale]);
      vacancies.applyScan.mockResolvedValue({
        created: [],
        updated: [{ vacancyId: 5, stage: VacancyStageEnum.EXTRACTED }],
        closedIds: [8]
      });

      const summary = await subjectUnderTest.scan({ sourceId: 1 });

      expect(events.queueExtraction).toHaveBeenCalledWith([5], { sourceId: 1, force: undefined });
      expect(events.vacanciesClosed).toHaveBeenCalledWith([8]);
      expect(summary).toMatchObject({ closed: 1, queued: 1 });
    });

    it('asks again before the LLM whether the source is still switched on', async () => {
      sources.findOne.mockResolvedValueOnce(SOURCE).mockResolvedValue({ ...SOURCE, source_is_active: false });

      await expect(subjectUnderTest.scan({ sourceId: 1 })).resolves.toMatchObject({ outcome: SourceScanOutcomeEnum.SKIPPED });
      expect(pages.read).toHaveBeenCalled();
      expect(listing.extract).not.toHaveBeenCalled();
      expect(vacancies.applyScan).not.toHaveBeenCalled();
      expect(sources.markFailed).not.toHaveBeenCalled();
    });

    it('does not open the browser for a source switched off while its page was read', async () => {
      listing.extract.mockResolvedValue({
        pages: 1,
        links: 3,
        positions: [],
        reused: 0,
        ignoredURLs: [],
        notPostings: [],
        gaps: []
      });
      sources.findOne
        .mockResolvedValueOnce(SOURCE)
        .mockResolvedValueOnce(SOURCE)
        .mockResolvedValue({ ...SOURCE, source_is_active: false });

      await subjectUnderTest.scan({ sourceId: 1 });

      expect(pages.read).toHaveBeenCalledTimes(1);
    });

    it('scans a switched-off source when forced and hands the force on to the extraction', async () => {
      sources.findOne.mockResolvedValue({ ...SOURCE, source_is_active: false });

      await expect(subjectUnderTest.scan({ sourceId: 1, force: true })).resolves.toMatchObject({ outcome: SourceScanOutcomeEnum.SCANNED });
      expect(events.queueExtraction).toHaveBeenCalledWith([10], { sourceId: 1, force: true });
    });

    it('refuses an unknown source', async () => {
      sources.findOne.mockResolvedValue(undefined);

      await expect(subjectUnderTest.scan({ sourceId: 9 })).rejects.toThrow('SOURCE_NOT_FOUND: 9');
    });

    it.each([
      ['switched off', { source_is_active: false }],
      ['stopped by the crawler', { source_status: SourceStatusEnum.BLOCKED }]
    ])('skips a source %s unless forced', async (_case, changes) => {
      sources.findOne.mockResolvedValue({ ...SOURCE, ...changes });

      await expect(subjectUnderTest.scan({ sourceId: 1 })).resolves.toMatchObject({ outcome: SourceScanOutcomeEnum.SKIPPED, links: 0 });
      expect(pages.read).not.toHaveBeenCalled();

      await expect(subjectUnderTest.scan({ sourceId: 1, force: true })).resolves.toMatchObject({ outcome: SourceScanOutcomeEnum.SCANNED });
    });

    it('never scans the source of a mailing, even when forced — its vacancies come from the e-mails', async () => {
      sources.findOne.mockResolvedValue({
        ...SOURCE,
        source_url: 'mailto:@jobs.example.com',
        source_fetch_mode: SourceFetchModeEnum.JOB_MAIL
      });

      await expect(subjectUnderTest.scan({ sourceId: 1, force: true })).resolves.toMatchObject({
        outcome: SourceScanOutcomeEnum.SKIPPED,
        links: 0
      });
      expect(pages.read).not.toHaveBeenCalled();
      expect(sources.markScanned).not.toHaveBeenCalled();
    });

    it.each([
      [CrawlErrorCodeEnum.ROBOTS_DISALLOWED, SourceStatusEnum.BLOCKED_BY_ROBOTS],
      [CrawlErrorCodeEnum.SOURCE_BLOCKED, SourceStatusEnum.BLOCKED]
    ])('stops the source on %s, tells the owner and yields nothing', async (code, status) => {
      pages.read.mockRejectedValue(new CrawlError(code, 'careers.example.com'));

      await expect(subjectUnderTest.scan({ sourceId: 1 })).resolves.toMatchObject({ outcome: SourceScanOutcomeEnum.BLOCKED });
      expect(sources.markFailed).toHaveBeenCalledWith(1, `${code}: careers.example.com`, status);
      expect(events.sourceBlocked).toHaveBeenCalledWith(1);
      expect(listing.extract).not.toHaveBeenCalled();
    });

    it.each([CrawlErrorCodeEnum.FETCH_FAILED, CrawlErrorCodeEnum.PRIVATE_ADDRESS])(
      'records a %s failure and passes it on, the source keeping its status',
      async code => {
        const failure = new CrawlError(code, 'careers.example.com');

        pages.read.mockRejectedValue(failure);

        await expect(subjectUnderTest.scan({ sourceId: 1 })).rejects.toBe(failure);
        expect(sources.markFailed).toHaveBeenCalledWith(1, failure.message, undefined);
        expect(events.sourceBlocked).not.toHaveBeenCalled();
      }
    );

    it('passes an error that is not a crawl failure on without recording it', async () => {
      pages.read.mockRejectedValue(new TypeError('bug'));

      await expect(subjectUnderTest.scan({ sourceId: 1 })).rejects.toThrow('bug');
      expect(sources.markFailed).not.toHaveBeenCalled();
    });

    it('records a failure after the page was fetched and passes it on', async () => {
      listing.extract.mockRejectedValue(new Error('LLM_OUTPUT_SCHEMA_INVALID: positions'));

      await expect(subjectUnderTest.scan({ sourceId: 1 })).rejects.toThrow('LLM_OUTPUT_SCHEMA_INVALID');
      expect(sources.markFailed).toHaveBeenCalledWith(1, 'LLM_OUTPUT_SCHEMA_INVALID: positions');
      expect(sources.markScanned).not.toHaveBeenCalled();
    });

    it('closes nothing when the page yielded no position although vacancies are open', async () => {
      listing.extract.mockResolvedValue({ pages: 1, links: 40, positions: [], reused: 0, ignoredURLs: [], notPostings: [], gaps: [] });
      vacancies.findOpenBySource.mockResolvedValue([{ vacancy_id: 5 } as VacancyRowType]);
      vacancies.applyScan.mockResolvedValue({ created: [], updated: [], closedIds: [] });

      await subjectUnderTest.scan({ sourceId: 1 });

      expect(vacancies.applyScan.mock.calls[0]?.[0].closeIds).toEqual([]);
    });

    it('closes nothing on an incomplete listing, rechecks the extracted vacancies not on it, warns and reports the gaps', async () => {
      const unseen = {
        vacancy_id: 8,
        vacancy_url: 'https://careers.example.com/jobs/8',
        vacancy_dedup_key: 'northwind|data engineer',
        vacancy_stage: VacancyStageEnum.EXTRACTED,
        vacancy_data: { title: 'Data Engineer' },
        vacancy_checked_at: null,
        vacancy_text_url: null
      } as unknown as VacancyRowType;
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      listing.extract.mockResolvedValue({
        pages: 1,
        links: 3,
        positions: [BACKEND, QA],
        reused: 0,
        ignoredURLs: [],
        notPostings: [],
        gaps: [ListingGapEnum.PAGINATION]
      });
      vacancies.findOpenBySource.mockResolvedValue([unseen]);

      const summary = await subjectUnderTest.scan({ sourceId: 1 });

      expect(vacancies.applyScan.mock.calls[0]?.[0]).toMatchObject({ closeIds: [], recheckIds: [8] });
      expect(events.queueExtraction).toHaveBeenCalledWith([10, 8], { sourceId: 1, force: undefined });
      expect(warn).toHaveBeenCalledWith({
        message: 'Listing is incomplete, nothing closed',
        source_id: 1,
        gaps: [ListingGapEnum.PAGINATION],
        open: 1,
        rechecked: 1
      });
      expect(summary).toMatchObject({ closed: 0, queued: 2, gaps: [ListingGapEnum.PAGINATION] });
    });

    it('warns once, as an empty listing, when an incomplete page yielded no position', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      listing.extract.mockResolvedValue({
        pages: 1,
        links: 0,
        positions: [],
        reused: 0,
        ignoredURLs: [],
        notPostings: [],
        gaps: [ListingGapEnum.SCROLL_LIMIT]
      });
      vacancies.findOpenBySource.mockResolvedValue([{ vacancy_id: 5 } as VacancyRowType]);
      vacancies.applyScan.mockResolvedValue({ created: [], updated: [], closedIds: [] });

      await subjectUnderTest.scan({ sourceId: 1 });

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.objectContaining({ message: 'Listing has no positions, nothing closed' }));
    });
  });
  describe('scan — a page whose list its scripts draw', () => {
    const EMPTY = { pages: 1, links: 4, positions: [], reused: 0, ignoredURLs: [], notPostings: [], gaps: [] };
    const RENDERED_LISTING: IListingLinks = { ...LISTING, pages: 1 };
    const RENDERED_READ = { ...EMPTY, links: 9, positions: [BACKEND] };

    it('reads a plain HTML page with no posting once in the browser and switches the source when postings show there', async () => {
      const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      pages.read.mockResolvedValueOnce(LISTING).mockResolvedValueOnce(RENDERED_LISTING);
      listing.extract.mockResolvedValueOnce(EMPTY).mockResolvedValueOnce(RENDERED_READ);

      const summary = await subjectUnderTest.scan({ sourceId: 1 });

      expect(pages.read).toHaveBeenNthCalledWith(1, SOURCE.source_url, SourceFetchModeEnum.HTML);
      expect(pages.read).toHaveBeenNthCalledWith(2, SOURCE.source_url, SourceFetchModeEnum.RENDERED);
      expect(listing.extract).toHaveBeenLastCalledWith(RENDERED_LISTING, 'Northwind', expect.anything());
      expect(sources.setFetchMode).toHaveBeenCalledWith(1, SourceFetchModeEnum.RENDERED);
      expect(logSpy).toHaveBeenCalledWith({
        message: 'Source fetch mode switched',
        source_id: 1,
        from: SourceFetchModeEnum.HTML,
        to: SourceFetchModeEnum.RENDERED,
        positions: 1
      });
      expect(summary).toMatchObject({ links: 9, positions: 1 });
    });

    it('keeps a page with no posting in the browser either as plain HTML', async () => {
      pages.read.mockResolvedValueOnce(LISTING).mockResolvedValueOnce(RENDERED_LISTING);
      listing.extract.mockResolvedValue(EMPTY);

      const summary = await subjectUnderTest.scan({ sourceId: 1 });

      expect(sources.setFetchMode).not.toHaveBeenCalled();
      expect(summary).toMatchObject({ outcome: SourceScanOutcomeEnum.SCANNED, links: 4, positions: 0 });
    });

    it('keeps the plain HTML reading when the browser fails, and warns', async () => {
      const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      pages.read.mockResolvedValueOnce(LISTING).mockRejectedValueOnce(new Error('browserType.launch: Executable does not exist'));
      listing.extract.mockResolvedValue(EMPTY);

      await expect(subjectUnderTest.scan({ sourceId: 1 })).resolves.toMatchObject({ outcome: SourceScanOutcomeEnum.SCANNED, positions: 0 });
      expect(sources.setFetchMode).not.toHaveBeenCalled();
      expect(sources.markFailed).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith({
        message: 'Rendered page not read',
        source_id: 1,
        reason: 'browserType.launch: Executable does not exist'
      });
    });

    it.each([
      ['a plain HTML page that shows its postings', SourceFetchModeEnum.HTML, [BACKEND]],
      ['a rendered page with no posting', SourceFetchModeEnum.RENDERED, []]
    ])('never opens %s in the browser again', async (_case, mode, positions) => {
      sources.findOne.mockResolvedValue({ ...SOURCE, source_fetch_mode: mode });
      listing.extract.mockResolvedValue({ ...EMPTY, positions });

      await subjectUnderTest.scan({ sourceId: 1 });

      expect(pages.read).toHaveBeenCalledTimes(1);
      expect(sources.setFetchMode).not.toHaveBeenCalled();
    });
  });

  describe('scan — readings of earlier scans', () => {
    const DAY_MS = 86_400_000;
    const ABOUT = { url: 'https://careers.example.com/about', hash: 'a'.repeat(64) };
    const BLOG = { url: 'https://careers.example.com/blog', hash: 'b'.repeat(64) };
    const STORED_JOB = {
      ...BACKEND,
      roleFamily: RoleFamilyEnum.BACKEND,
      level: SeniorityLevelEnum.SENIOR,
      listingReadAt: new Date('2026-11-28T10:00:00Z')
    };

    it('gives the extraction the vacancies read before and the links not postings, fresh and stale apart', async () => {
      vacancies.findListedBySource.mockResolvedValue([STORED_JOB]);
      listingLinks.findBySource.mockResolvedValue([
        { ...ABOUT, readAt: new Date(Date.now() - DAY_MS) },
        { ...BLOG, readAt: new Date(Date.now() - 8 * DAY_MS) }
      ]);

      await subjectUnderTest.scan({ sourceId: 1 });

      expect(vacancies.findListedBySource).toHaveBeenCalledWith(1, [LISTING.candidates[0]?.url]);
      expect(listingLinks.findBySource).toHaveBeenCalledWith(1);
      expect(listing.extract).toHaveBeenCalledWith(LISTING, 'Northwind', {
        vacancies: new Map([[STORED_JOB.url, STORED_JOB]]),
        notPostings: new Map([[ABOUT.url, ABOUT.hash]]),
        staleNotPostings: new Map([[BLOG.url, BLOG.hash]])
      });
    });

    it('stores the links not postings and forgets the rest on a whole listing, reporting what was reused and ignored', async () => {
      listing.extract.mockResolvedValue({
        pages: 1,
        links: 3,
        positions: [BACKEND],
        reused: 1,
        ignoredURLs: [ABOUT.url],
        notPostings: [BLOG],
        gaps: []
      });

      const summary = await subjectUnderTest.scan({ sourceId: 1 });

      expect(listingLinks.replaceForSource).toHaveBeenCalledWith(1, [BLOG], [ABOUT.url], true);
      expect(summary).toMatchObject({ reused: 1, ignored: 1 });
    });

    it.each([
      ['an incomplete listing', { links: 3, gaps: [ListingGapEnum.PAGINATION] }],
      ['a listing without links', { links: 0, gaps: [] }]
    ])('forgets nothing on %s', async (_case, changes) => {
      listing.extract.mockResolvedValue({ pages: 1, positions: [], reused: 0, ignoredURLs: [], notPostings: [], ...changes });

      await subjectUnderTest.scan({ sourceId: 1 });

      expect(listingLinks.replaceForSource).toHaveBeenCalledWith(1, [], [], false);
    });

    it('warns and finishes the scan when the links not postings could not be stored', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      listingLinks.replaceForSource.mockRejectedValue(new Error('connection lost'));

      await expect(subjectUnderTest.scan({ sourceId: 1 })).resolves.toMatchObject({ outcome: SourceScanOutcomeEnum.SCANNED });
      expect(warn).toHaveBeenCalledWith({ message: 'Links that are not postings not stored', source_id: 1, reason: 'connection lost' });
      expect(events.queueExtraction).toHaveBeenCalled();
      expect(sources.markScanned).toHaveBeenCalledWith(1);
    });

    it('gives a board the vacancies read before by the URLs of its positions', async () => {
      const board = {
        company: 'Northwind',
        positions: [
          {
            externalId: '7',
            url: 'https://job-boards.greenhouse.io/northwind/jobs/7',
            title: 'Backend Engineer',
            country: 'IL',
            city: 'Haifa',
            workMode: WorkModeEnum.HYBRID,
            location: 'Haifa',
            department: null
          }
        ]
      };

      sources.findOne.mockResolvedValue({ ...SOURCE, source_fetch_mode: SourceFetchModeEnum.ATS });
      atsListing.fetch.mockResolvedValue(board);
      atsListing.classify.mockResolvedValue({ pages: 1, links: 1, positions: [], reused: 0, ignoredURLs: [], notPostings: [], gaps: [] });

      await subjectUnderTest.scan({ sourceId: 1 });

      expect(vacancies.findListedBySource).toHaveBeenCalledWith(1, ['https://job-boards.greenhouse.io/northwind/jobs/7']);
    });
  });
});
