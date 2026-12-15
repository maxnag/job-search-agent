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
import { vacancyDedupKey } from '../../vacancies/helpers/vacancy-key.helper.js';
import type { VacancyRowType } from '../../vacancies/interfaces/vacancy-row.interface.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { ListingGapEnum } from '../enums/listing-gap.enum.js';
import { SourceScanOutcomeEnum } from '../enums/source-scan-outcome.enum.js';
import { listingReading } from '../helpers/listing-memory.helper.js';
import type { IListedPosition } from '../interfaces/listed-position.interface.js';
import type { IListingExtraction } from '../interfaces/listing-extraction.interface.js';
import type { IListingReadContext } from '../interfaces/listing-read-context.interface.js';
import type { IListingReader } from '../interfaces/listing-reader.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { ListingLinkRepository } from '../repositories/listing-link.repository.js';
import { SourceRepository } from '../repositories/source.repository.js';
import { ListingReaderRegistry } from './listing-reader.registry.js';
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

/**
 * What the reader of the source fetched — the orchestrator only hands it on
 */
const FETCHED = { listing: 'of the source' };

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

const EXTRACTION: IListingExtraction = {
  pages: 2,
  links: 3,
  positions: [BACKEND, QA],
  reused: 0,
  ignoredURLs: [],
  notPostings: [],
  readLinks: [],
  rememberedURLs: [],
  gaps: []
};

describe('SourceScanOrchestrator (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: SourceScanOrchestrator;
  let registry: DeepMocked<ListingReaderRegistry>;
  let reader: DeepMocked<IListingReader>;
  let preferences: DeepMocked<ProfilePreferencesService>;
  let events: DeepMocked<PipelineEventsService>;
  let sources: DeepMocked<SourceRepository>;
  let vacancies: DeepMocked<VacancyRepository>;
  let listingLinks: DeepMocked<ListingLinkRepository>;
  let queue: DeepMocked<Queue>;

  beforeEach(async () => {
    registry = createMock<ListingReaderRegistry>();
    reader = createMock<IListingReader>({ modes: [SourceFetchModeEnum.HTML], closesUnseen: true });
    preferences = createMock<ProfilePreferencesService>();
    events = createMock<PipelineEventsService>();
    sources = createMock<SourceRepository>();
    vacancies = createMock<VacancyRepository>();
    listingLinks = createMock<ListingLinkRepository>();
    queue = createMock<Queue>();
    sources.findOne.mockResolvedValue(SOURCE);
    registry.findOne.mockReturnValue(reader);
    reader.fetch.mockResolvedValue(FETCHED);
    reader.read.mockResolvedValue(EXTRACTION);
    preferences.findAll.mockResolvedValue([
      { name: 'developer', preferences: { role_families: [RoleFamilyEnum.BACKEND], places: [], excluded_companies: [] } }
    ]);
    vacancies.findKnown.mockResolvedValue([]);
    vacancies.findOpenBySource.mockResolvedValue([]);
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
        { provide: ListingReaderRegistry, useValue: registry },
        { provide: ProfilePreferencesService, useValue: preferences },
        { provide: PipelineEventsService, useValue: events },
        { provide: SourceRepository, useValue: sources },
        { provide: VacancyRepository, useValue: vacancies },
        { provide: ListingLinkRepository, useValue: listingLinks },
        { provide: getQueueToken(QueueNameEnum.SEARCH), useValue: queue },
        {
          provide: ConfigService,
          useValue: createConfigMock({ SEARCH_JITTER_MS: 600_000, VACANCY_RECHECK_MS: 86_400_000 })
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

  describe('scan', () => {
    it('fetches the listing, screens the positions by the profiles, writes the plan and queues the listed ones', async () => {
      const summary = await subjectUnderTest.scan({ sourceId: 1 });

      expect(registry.findOne).toHaveBeenCalledWith('html');
      expect(reader.fetch).toHaveBeenCalledWith(SOURCE);
      expect(reader.read).toHaveBeenCalledWith(
        {
          source: SOURCE,
          request: { sourceId: 1 },
          profiles: [expect.objectContaining({ name: 'developer' })],
          hasOpenVacancies: false,
          isSwitchedOff: expect.any(Function) as () => Promise<boolean>
        },
        FETCHED
      );
      expect(vacancies.findOpenBySource).toHaveBeenCalledWith(1);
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
      expect(reader.fetch).toHaveBeenCalled();
      expect(reader.read).not.toHaveBeenCalled();
      expect(vacancies.applyScan).not.toHaveBeenCalled();
      expect(sources.markFailed).not.toHaveBeenCalled();
    });

    it('lets the reader ask whether the source was switched off during the reading', async () => {
      let context: IListingReadContext | undefined;

      reader.read.mockImplementation((given: IListingReadContext) => {
        context = given;

        return Promise.resolve(EXTRACTION);
      });
      sources.findOne
        .mockResolvedValueOnce(SOURCE)
        .mockResolvedValueOnce(SOURCE)
        .mockResolvedValue({ ...SOURCE, source_is_active: false });

      await subjectUnderTest.scan({ sourceId: 1 });

      await expect(context?.isSwitchedOff()).resolves.toBe(true);
    });

    it('tells the reader of a forced scan that its source is never switched off', async () => {
      let context: IListingReadContext | undefined;

      reader.read.mockImplementation((given: IListingReadContext) => {
        context = given;

        return Promise.resolve(EXTRACTION);
      });
      sources.findOne.mockResolvedValue({ ...SOURCE, source_is_active: false });

      await subjectUnderTest.scan({ sourceId: 1, force: true });

      await expect(context?.isSwitchedOff()).resolves.toBe(false);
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
      expect(reader.fetch).not.toHaveBeenCalled();

      await expect(subjectUnderTest.scan({ sourceId: 1, force: true })).resolves.toMatchObject({ outcome: SourceScanOutcomeEnum.SCANNED });
    });

    it.each([
      ['of a mailing — its vacancies come from the e-mails', 'mailto:@jobs.example.com', SourceFetchModeEnum.JOB_MAIL],
      ['of the vacancies added by hand — each comes by its link', 'manual:', SourceFetchModeEnum.MANUAL]
    ])('never scans the source %s, even when forced', async (_case, url, mode) => {
      sources.findOne.mockResolvedValue({ ...SOURCE, source_url: url, source_fetch_mode: mode });

      await expect(subjectUnderTest.scan({ sourceId: 1, force: true })).resolves.toMatchObject({
        outcome: SourceScanOutcomeEnum.SKIPPED,
        links: 0
      });
      expect(registry.findOne).not.toHaveBeenCalled();
      expect(sources.markScanned).not.toHaveBeenCalled();
    });

    it.each([
      [CrawlErrorCodeEnum.ROBOTS_DISALLOWED, SourceStatusEnum.BLOCKED_BY_ROBOTS],
      [CrawlErrorCodeEnum.SOURCE_BLOCKED, SourceStatusEnum.BLOCKED]
    ])('stops the source on %s, tells the owner and yields nothing', async (code, status) => {
      reader.fetch.mockRejectedValue(new CrawlError(code, 'careers.example.com'));

      await expect(subjectUnderTest.scan({ sourceId: 1 })).resolves.toMatchObject({ outcome: SourceScanOutcomeEnum.BLOCKED });
      expect(sources.markFailed).toHaveBeenCalledWith(1, `${code}: careers.example.com`, status);
      expect(events.sourceBlocked).toHaveBeenCalledWith(1);
      expect(reader.read).not.toHaveBeenCalled();
    });

    it.each([CrawlErrorCodeEnum.FETCH_FAILED, CrawlErrorCodeEnum.PRIVATE_ADDRESS])(
      'records a %s failure and passes it on, the source keeping its status',
      async code => {
        const failure = new CrawlError(code, 'careers.example.com');

        reader.fetch.mockRejectedValue(failure);

        await expect(subjectUnderTest.scan({ sourceId: 1 })).rejects.toBe(failure);
        expect(sources.markFailed).toHaveBeenCalledWith(1, failure.message, undefined);
        expect(events.sourceBlocked).not.toHaveBeenCalled();
      }
    );

    it('passes an error that is not a crawl failure on without recording it', async () => {
      reader.fetch.mockRejectedValue(new TypeError('bug'));

      await expect(subjectUnderTest.scan({ sourceId: 1 })).rejects.toThrow('bug');
      expect(sources.markFailed).not.toHaveBeenCalled();
    });

    it.each([
      'ATS_RESPONSE_INVALID: Greenhouse board northwind does not match the schema',
      'SOURCE_URL_NOT_ATS: source 1',
      'FEED_INVALID: source 1 answered no RSS or Atom feed'
    ])('records %j as the failure of the source and passes it on', async message => {
      reader.fetch.mockRejectedValue(new Error(message));

      await expect(subjectUnderTest.scan({ sourceId: 1 })).rejects.toThrow(message);
      expect(sources.markFailed).toHaveBeenCalledWith(1, message);
      expect(events.sourceBlocked).not.toHaveBeenCalled();
    });

    it('passes on the refusal of a mode no reader reads', async () => {
      registry.findOne.mockImplementation(() => {
        throw new Error('LISTING_MODE_UNSUPPORTED: "html"');
      });

      await expect(subjectUnderTest.scan({ sourceId: 1 })).rejects.toThrow('LISTING_MODE_UNSUPPORTED');
      expect(sources.markFailed).not.toHaveBeenCalled();
    });

    it('records a failure after the page was fetched and passes it on', async () => {
      reader.read.mockRejectedValue(new Error('LLM_OUTPUT_SCHEMA_INVALID: positions'));

      await expect(subjectUnderTest.scan({ sourceId: 1 })).rejects.toThrow('LLM_OUTPUT_SCHEMA_INVALID');
      expect(sources.markFailed).toHaveBeenCalledWith(1, 'LLM_OUTPUT_SCHEMA_INVALID: positions');
      expect(sources.markScanned).not.toHaveBeenCalled();
    });

    it('closes nothing when the page yielded no position although vacancies are open', async () => {
      reader.read.mockResolvedValue({
        pages: 1,
        links: 40,
        positions: [],
        reused: 0,
        ignoredURLs: [],
        notPostings: [],
        readLinks: [],
        rememberedURLs: [],
        gaps: []
      });
      vacancies.findOpenBySource.mockResolvedValue([{ vacancy_id: 5 } as VacancyRowType]);
      vacancies.applyScan.mockResolvedValue({ created: [], updated: [], closedIds: [] });

      await subjectUnderTest.scan({ sourceId: 1 });

      expect(vacancies.applyScan.mock.calls[0]?.[0].closeIds).toEqual([]);
    });

    it('closes nothing and asks for no open vacancy when the reader sees only a part of the listing', async () => {
      reader = createMock<IListingReader>({ modes: [SourceFetchModeEnum.FEED], closesUnseen: false });
      registry.findOne.mockReturnValue(reader);
      reader.fetch.mockResolvedValue(FETCHED);
      reader.read.mockResolvedValue({ ...EXTRACTION, unread: 3 });

      const summary = await subjectUnderTest.scan({ sourceId: 1 });

      expect(vacancies.findOpenBySource).not.toHaveBeenCalled();
      expect(vacancies.applyScan.mock.calls[0]?.[0].closeIds).toEqual([]);
      expect(summary).toMatchObject({ outcome: 'scanned', unread: 3 });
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

      reader.read.mockResolvedValue({
        pages: 1,
        links: 3,
        positions: [BACKEND, QA],
        reused: 0,
        ignoredURLs: [],
        notPostings: [],
        readLinks: [],
        rememberedURLs: [],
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

      reader.read.mockResolvedValue({
        pages: 1,
        links: 0,
        positions: [],
        reused: 0,
        ignoredURLs: [],
        notPostings: [],
        readLinks: [],
        rememberedURLs: [],
        gaps: [ListingGapEnum.SCROLL_LIMIT]
      });
      vacancies.findOpenBySource.mockResolvedValue([{ vacancy_id: 5 } as VacancyRowType]);
      vacancies.applyScan.mockResolvedValue({ created: [], updated: [], closedIds: [] });

      await subjectUnderTest.scan({ sourceId: 1 });

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.objectContaining({ message: 'Listing has no positions, nothing closed' }));
    });
  });

  describe('scan — links that are not postings', () => {
    const ABOUT = { url: 'https://careers.example.com/about', hash: 'a'.repeat(64) };
    const BLOG = { url: 'https://careers.example.com/blog', hash: 'b'.repeat(64) };

    it('stores the links not postings and forgets the rest on a whole listing, reporting what was reused and ignored', async () => {
      reader.read.mockResolvedValue({
        pages: 1,
        links: 3,
        positions: [BACKEND],
        reused: 1,
        ignoredURLs: [ABOUT.url],
        notPostings: [BLOG],
        readLinks: [],
        rememberedURLs: [],
        gaps: []
      });

      const summary = await subjectUnderTest.scan({ sourceId: 1 });

      expect(listingLinks.replaceForSource).toHaveBeenCalledWith({
        sourceId: 1,
        notPostings: [BLOG],
        duplicates: [],
        keptURLs: [ABOUT.url],
        forget: true
      });
      expect(summary).toMatchObject({ reused: 1, ignored: 1 });
    });

    it.each([
      ['an incomplete listing', { links: 3, gaps: [ListingGapEnum.PAGINATION] }],
      ['a listing without links', { links: 0, gaps: [] }]
    ])('forgets nothing on %s', async (_case, changes) => {
      reader.read.mockResolvedValue({
        pages: 1,
        positions: [],
        reused: 0,
        ignoredURLs: [],
        notPostings: [],
        readLinks: [],
        rememberedURLs: [],
        ...changes
      });

      await subjectUnderTest.scan({ sourceId: 1 });

      expect(listingLinks.replaceForSource).toHaveBeenCalledWith({
        sourceId: 1,
        notPostings: [],
        duplicates: [],
        keptURLs: [],
        forget: false
      });
    });

    it('stores a position read on this scan that is a duplicate with its reading, keeps a remembered one, drops one now its own', async () => {
      const remembered = { ...QA, url: 'https://careers.example.com/jobs/3' };
      const ownNow = { ...QA, url: 'https://careers.example.com/jobs/4', title: 'Data Engineer' };

      reader.read.mockResolvedValue({
        pages: 1,
        links: 4,
        positions: [BACKEND, QA, remembered, ownNow],
        reused: 2,
        ignoredURLs: [],
        notPostings: [],
        readLinks: [
          { url: BACKEND.url, hash: 'b'.repeat(64) },
          { url: QA.url, hash: 'q'.repeat(64) }
        ],
        rememberedURLs: [remembered.url, ownNow.url],
        gaps: []
      });
      vacancies.findKnown.mockResolvedValue([
        {
          vacancy_id: 30,
          source_id: 2,
          vacancy_url: 'https://other.example.com/jobs/30',
          vacancy_dedup_key: vacancyDedupKey(QA.company, QA.title),
          vacancy_dedup_country: 'IL',
          vacancy_data: null
        } as unknown as VacancyRowType,
        {
          vacancy_id: 31,
          source_id: 2,
          vacancy_url: remembered.url,
          vacancy_dedup_key: 'contoso|qa engineer',
          vacancy_dedup_country: 'IL',
          vacancy_data: null
        } as unknown as VacancyRowType
      ]);

      await subjectUnderTest.scan({ sourceId: 1 });

      expect(listingLinks.replaceForSource).toHaveBeenCalledWith({
        sourceId: 1,
        notPostings: [],
        duplicates: [{ url: QA.url, hash: 'q'.repeat(64), reading: listingReading(QA) }],
        keptURLs: [remembered.url],
        forget: true
      });
    });

    it('tells the reader whether the source has open vacancies, read before the listing', async () => {
      vacancies.findOpenBySource.mockResolvedValue([{ vacancy_id: 5 } as VacancyRowType]);

      await subjectUnderTest.scan({ sourceId: 1 });

      expect(reader.read.mock.calls[0]?.[0]).toMatchObject({ hasOpenVacancies: true });
    });

    it('warns and finishes the scan when the links not postings could not be stored', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      listingLinks.replaceForSource.mockRejectedValue(new Error('connection lost'));

      await expect(subjectUnderTest.scan({ sourceId: 1 })).resolves.toMatchObject({ outcome: SourceScanOutcomeEnum.SCANNED });
      expect(warn).toHaveBeenCalledWith({ message: 'Links that are not vacancies not stored', source_id: 1, reason: 'connection lost' });
      expect(events.queueExtraction).toHaveBeenCalled();
      expect(sources.markScanned).toHaveBeenCalledWith(1);
    });
  });
});
