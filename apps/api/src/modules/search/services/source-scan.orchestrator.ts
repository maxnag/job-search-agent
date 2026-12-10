import { randomInt } from 'node:crypto';

import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';

import { JobNameEnum, SourceFetchModeEnum, SourceStatusEnum, VacancyStageEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import { RequestContextService } from '../../logging/services/request-context.service.js';
import { vacancyDedupKey } from '../../vacancies/helpers/vacancy-key.helper.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { SourceScanOutcomeEnum } from '../enums/source-scan-outcome.enum.js';
import { listingSkipReason } from '../helpers/listing-filter.helper.js';
import { planListingScan } from '../helpers/listing-scan.helper.js';
import type { IFeedListing } from '../interfaces/feed-listing.interface.js';
import type { IListingExtraction } from '../interfaces/listing-extraction.interface.js';
import type { IListingLinks } from '../interfaces/listing-links.interface.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import type { IProfilePreferencesEntry } from '../interfaces/profile-preferences-entry.interface.js';
import type { IScanSourceJob } from '../interfaces/scan-source-job.interface.js';
import type { IScanSourceRequest } from '../interfaces/scan-source-request.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import type { ISourceScanSummary } from '../interfaces/source-scan-summary.interface.js';
import { ListingLinkRepository } from '../repositories/listing-link.repository.js';
import { SourceRepository } from '../repositories/source.repository.js';
import { ATSListingService } from './a-t-s-listing.service.js';
import { FeedListingService } from './feed-listing.service.js';
import { ListingExtractionService } from './listing-extraction.service.js';
import { ListingPagesService } from './listing-pages.service.js';
import { ProfilePreferencesService } from './profile-preferences.service.js';

/**
 * Crawler refusals that stop a source until the owner resets its status
 *
 * @type {ReadonlyMap<CrawlErrorCodeEnum, SourceStatusEnum>}
 */
const STOPPING_ERRORS: ReadonlyMap<CrawlErrorCodeEnum, SourceStatusEnum> = new Map([
  [CrawlErrorCodeEnum.ROBOTS_DISALLOWED, SourceStatusEnum.BLOCKED_BY_ROBOTS],
  [CrawlErrorCodeEnum.SOURCE_BLOCKED, SourceStatusEnum.BLOCKED]
]);

/**
 * Codes of the errors that are failures of the source itself, not of the crawl or of the code
 *
 * @type {readonly string[]}
 */
const SOURCE_FAILURE_CODES: readonly string[] = ['ATS_RESPONSE_INVALID', 'FEED_INVALID', 'SOURCE_URL_NOT_ATS'];

/**
 * True for an error whose message starts with the code of a source failure
 *
 * @param {unknown} error
 *
 * @returns {boolean}
 */
function isSourceFailure(error: unknown): error is Error {
  return error instanceof Error && SOURCE_FAILURE_CODES.some(code => error.message.startsWith(`${code}:`));
}

/**
 * Milliseconds in a minute
 *
 * @type {number}
 */
const MINUTE_MS = 60_000;

/**
 * Milliseconds in an hour
 *
 * @type {number}
 */
const HOUR_MS = 3_600_000;

/**
 * Milliseconds in a day
 *
 * @type {number}
 */
const DAY_MS = 86_400_000;

/**
 * Scans the career pages: fetch the listing politely — its pages, the positions of an applicant tracking system board,
 * or the entries of a feed with the pages of the new ones — let the LLM pick and classify the positions, drop the ones
 * no profile searches for by code, write the vacancies, queue the new ones for extraction, tell the owner about the
 * vacancies they heard of that are gone. A feed shows only its latest entries, so its scan closes nothing
 */
@Injectable()
export class SourceScanOrchestrator {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(SourceScanOrchestrator.name);

  /**
   * @param {ListingPagesService} listingPagesService
   * @param {ListingExtractionService} listingExtractionService
   * @param {ATSListingService} atsListingService
   * @param {FeedListingService} feedListingService
   * @param {ProfilePreferencesService} profilePreferencesService
   * @param {PipelineEventsService} pipelineEventsService
   * @param {SourceRepository} sourceRepository
   * @param {VacancyRepository} vacancyRepository
   * @param {ListingLinkRepository} listingLinkRepository
   * @param {Queue} searchQueue
   * @param {ConfigService<IEnv, true>} configService
   * @param {RequestContextService} requestContext
   */
  constructor(
    private readonly listingPagesService: ListingPagesService,
    private readonly listingExtractionService: ListingExtractionService,
    private readonly atsListingService: ATSListingService,
    private readonly feedListingService: FeedListingService,
    private readonly profilePreferencesService: ProfilePreferencesService,
    private readonly pipelineEventsService: PipelineEventsService,
    private readonly sourceRepository: SourceRepository,
    private readonly vacancyRepository: VacancyRepository,
    private readonly listingLinkRepository: ListingLinkRepository,
    @InjectQueue('search') private readonly searchQueue: Queue,
    private readonly configService: ConfigService<IEnv, true>,
    private readonly requestContext: RequestContextService
  ) {}

  /**
   * Queue a scan of every scannable source, each shifted by a random delay up to `SEARCH_JITTER_MINUTES`; a source
   * whose scan is still waiting is not queued twice
   *
   * @returns {Promise<number>} The number of sources queued
   */
  async queueScans(): Promise<number> {
    const sources = await this.sourceRepository.findScannable();
    const jitterMs = this.configService.get('SEARCH_JITTER_MINUTES', { infer: true }) * MINUTE_MS;

    await Promise.all(
      sources.map(async source =>
        this.searchQueue.add(
          JobNameEnum.SCAN_SOURCE,
          this.requestContext.jobData({ source_id: source.source_id } satisfies IScanSourceJob),
          {
            delay: randomInt(0, jitterMs + 1),
            deduplication: { id: `${JobNameEnum.SCAN_SOURCE}:${source.source_id}` }
          }
        )
      )
    );

    this.logger.log({ message: 'Source scans queued', sources: sources.length });

    return sources.length;
  }

  /**
   * Queue the scan of one source now; a scan of it still waiting is not queued twice
   *
   * @param {number} sourceId
   *
   * @returns {Promise<void>}
   */
  async queueScan(sourceId: number): Promise<void> {
    await this.searchQueue.add(JobNameEnum.SCAN_SOURCE, this.requestContext.jobData({ source_id: sourceId } satisfies IScanSourceJob), {
      deduplication: { id: `${JobNameEnum.SCAN_SOURCE}:${sourceId}` }
    });
  }

  /**
   * Scan one source; one switched off is not scanned unless forced — asked before the fetch and again before the LLM
   *
   * @param {IScanSourceRequest} request
   *
   * @throws {Error} `SOURCE_NOT_FOUND` if there is no such source
   * @throws {CrawlError} If the page was not fetched for a reason that does not stop the source
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID`, `PROFILE_PREFERENCES_INVALID` or a transient LLM / database error
   *
   * @returns {Promise<ISourceScanSummary>}
   */
  async scan(request: IScanSourceRequest): Promise<ISourceScanSummary> {
    const source = await this.sourceRepository.findOne(request.sourceId);

    if (!source) {
      throw new Error(`SOURCE_NOT_FOUND: ${request.sourceId}`);
    }

    if (source.source_fetch_mode === SourceFetchModeEnum.JOB_MAIL) {
      this.logger.debug({ message: 'Job mail source not scanned', source_id: source.source_id });

      return this.summary(source.source_id, SourceScanOutcomeEnum.SKIPPED);
    }

    if (!request.force && (!source.source_is_active || source.source_status !== SourceStatusEnum.OK)) {
      this.logger.debug({ message: 'Source not scanned', source_id: source.source_id, status: source.source_status });

      return this.summary(source.source_id, SourceScanOutcomeEnum.SKIPPED);
    }

    if (source.source_fetch_mode === SourceFetchModeEnum.ATS) {
      const board = await this.fetchListing(source, async () => this.atsListingService.fetch(source));

      if (!board) {
        return this.summary(source.source_id, SourceScanOutcomeEnum.BLOCKED);
      }

      return this.processListing(source, request, async profiles =>
        this.atsListingService.classify(
          source,
          board,
          profiles,
          await this.listingMemory(
            source.source_id,
            board.positions.map(position => position.url)
          )
        )
      );
    }

    if (source.source_fetch_mode === SourceFetchModeEnum.FEED) {
      const feed = await this.fetchListing(source, async () => this.readFeed(source));

      if (!feed) {
        return this.summary(source.source_id, SourceScanOutcomeEnum.BLOCKED);
      }

      return this.processListing(source, request, async () => this.feedListingService.classify(source, feed));
    }

    const listing = await this.fetchListing(source, async () => this.listingPagesService.read(source.source_url, source.source_fetch_mode));

    if (!listing) {
      return this.summary(source.source_id, SourceScanOutcomeEnum.BLOCKED);
    }

    return this.processListing(source, request, async () => this.readCareerPage(source, listing, request));
  }

  /**
   * Fetch the feed of a source and the pages of its new entries, with what earlier scans read of them
   *
   * @param {SourceRowType} source
   *
   * @throws {CrawlError} If the feed was not fetched, or the site refused the crawler on a page
   * @throws {Error} `FEED_INVALID` if the source answers no RSS or Atom feed
   *
   * @returns {Promise<IFeedListing>}
   */
  private async readFeed(source: SourceRowType): Promise<IFeedListing> {
    const entries = await this.feedListingService.fetchEntries(source);
    const memory = await this.listingMemory(
      source.source_id,
      entries.map(entry => entry.url)
    );

    return this.feedListingService.readPages(source, entries, memory);
  }

  /**
   * Whether the source of a scan is switched off now; a forced scan never asks
   *
   * @param {IScanSourceRequest} request
   *
   * @returns {Promise<boolean>}
   */
  private async isSwitchedOff(request: IScanSourceRequest): Promise<boolean> {
    if (request.force) {
      return false;
    }

    const source = await this.sourceRepository.findOne(request.sourceId);

    return source !== undefined && !source.source_is_active;
  }

  /**
   * Read the links of a career page. A plain HTML page in which no posting was found is opened once in the browser:
   * the list of a page drawn by its scripts is there only — when postings show up, the source is fetched so from now
   * on. A page with no posting in the browser either stays plain HTML and is tried again at its next empty scan
   *
   * @param {SourceRowType} source
   * @param {IListingLinks} listing
   * @param {IScanSourceRequest} request
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` or a transient LLM / database error of the plain HTML reading
   *
   * @returns {Promise<IListingExtraction>}
   */
  private async readCareerPage(source: SourceRowType, listing: IListingLinks, request: IScanSourceRequest): Promise<IListingExtraction> {
    const read = await this.readLinks(source, listing);

    if (source.source_fetch_mode !== SourceFetchModeEnum.HTML || read.positions.length > 0 || (await this.isSwitchedOff(request))) {
      return read;
    }

    return (await this.readRendered(source)) ?? read;
  }

  /**
   * Read the page of a plain HTML source in the browser; positions found there switch the source to `rendered`. Any
   * failure keeps the source as it is — the plain HTML reading stands
   *
   * @param {SourceRowType} source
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
      await this.listingMemory(
        source.source_id,
        listing.candidates.map(candidate => candidate.url)
      )
    );
  }

  /**
   * What earlier scans of a source read of the links of its listing: its vacancies the LLM has read and its links the
   * LLM did not take for postings — within the last `LISTING_LINK_FORGET_DAYS`, and longer ago
   *
   * @param {number} sourceId
   * @param {readonly string[]} urls Links of the listing
   *
   * @returns {Promise<IListingMemory>}
   */
  private async listingMemory(sourceId: number, urls: readonly string[]): Promise<IListingMemory> {
    const [vacancies, links] = await Promise.all([
      this.vacancyRepository.findListedBySource(sourceId, urls),
      this.listingLinkRepository.findBySource(sourceId)
    ]);
    const readAfter = Date.now() - this.configService.get('LISTING_LINK_FORGET_DAYS', { infer: true }) * DAY_MS;
    const hashes = (isFresh: boolean): Map<string, string> =>
      new Map(links.filter(link => link.readAt.getTime() > readAfter === isFresh).map(link => [link.url, link.hash]));

    return {
      vacancies: new Map(vacancies.map(vacancy => [vacancy.url, vacancy])),
      notPostings: hashes(true),
      staleNotPostings: hashes(false)
    };
  }

  /**
   * Store the links of a listing that are not job postings; a listing seen whole forgets the ones gone from it, an
   * empty one forgets nothing. A failure costs only an LLM reading of the links on the next scan, so it is logged and
   * the scan goes on
   *
   * @param {number} sourceId
   * @param {IListingExtraction} listing
   *
   * @returns {Promise<void>}
   */
  private async rememberNotPostings(sourceId: number, listing: IListingExtraction): Promise<void> {
    try {
      await this.listingLinkRepository.replaceForSource(
        sourceId,
        listing.notPostings,
        listing.ignoredURLs,
        listing.gaps.length === 0 && listing.links > 0
      );
    } catch (error) {
      this.logger.warn({ message: 'Links that are not postings not stored', source_id: sourceId, reason: (error as Error).message });
    }
  }

  /**
   * Fetch the listing — its pages, or the positions of a board; a refusal that stops the source marks it, tells the
   * owner and yields nothing
   *
   * @param {SourceRowType} source
   * @param {() => Promise<TListing>} fetch
   *
   * @template TListing
   *
   * @throws {CrawlError} If the listing was not fetched for another reason — the source keeps its status
   * @throws {Error} `SOURCE_URL_NOT_ATS` or `ATS_RESPONSE_INVALID` — the source is marked failed; any other error is
   *   passed on without marking the source — a bug is not the source's failure
   *
   * @returns {Promise<TListing | undefined>}
   */
  private async fetchListing<TListing>(source: SourceRowType, fetch: () => Promise<TListing>): Promise<TListing | undefined> {
    try {
      return await fetch();
    } catch (error) {
      if (!(error instanceof CrawlError)) {
        if (isSourceFailure(error)) {
          await this.sourceRepository.markFailed(source.source_id, error.message);
        }

        throw error;
      }

      const status = STOPPING_ERRORS.get(error.code);

      await this.sourceRepository.markFailed(source.source_id, error.message, status);

      if (!status) {
        throw error;
      }

      this.logger.warn({ message: 'Source stopped', source_id: source.source_id, status, reason: error.message });
      await this.pipelineEventsService.sourceBlocked(source.source_id);

      return undefined;
    }
  }

  /**
   * Classify, screen and write the positions of a fetched listing, queue what follows; a failure marks the source. A source
   * switched off meanwhile is left as it is
   *
   * @param {SourceRowType} source
   * @param {IScanSourceRequest} request
   * @param {(profiles: readonly IProfilePreferencesEntry[]) => Promise<IListingExtraction>} extract
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID`, `PROFILE_PREFERENCES_INVALID` or a transient LLM / database error
   *
   * @returns {Promise<ISourceScanSummary>}
   */
  private async processListing(
    source: SourceRowType,
    request: IScanSourceRequest,
    extract: (profiles: readonly IProfilePreferencesEntry[]) => Promise<IListingExtraction>
  ): Promise<ISourceScanSummary> {
    if (await this.isSwitchedOff(request)) {
      this.logger.debug({ message: 'Source switched off during its scan', source_id: source.source_id });

      return this.summary(source.source_id, SourceScanOutcomeEnum.SKIPPED);
    }

    try {
      return await this.writeListing(source, request, extract);
    } catch (error) {
      await this.sourceRepository.markFailed(source.source_id, (error as Error).message);

      throw error;
    }
  }

  /**
   * Screen and write the positions of a listing, queue what follows
   *
   * @param {SourceRowType} source
   * @param {IScanSourceRequest} request
   * @param {(profiles: readonly IProfilePreferencesEntry[]) => Promise<IListingExtraction>} extract
   *
   * @returns {Promise<ISourceScanSummary>}
   */
  private async writeListing(
    source: SourceRowType,
    request: IScanSourceRequest,
    extract: (profiles: readonly IProfilePreferencesEntry[]) => Promise<IListingExtraction>
  ): Promise<ISourceScanSummary> {
    const profiles = await this.profilePreferencesService.findAll();
    const listing = await extract(profiles);
    const positions = listing.positions.map(position => ({ ...position, skipReason: listingSkipReason(position, profiles) }));
    const [known, open] = await Promise.all([
      this.vacancyRepository.findKnown(
        positions.map(position => position.url),
        positions.map(position => vacancyDedupKey(position.company, position.title))
      ),
      source.source_fetch_mode === SourceFetchModeEnum.FEED ? [] : this.vacancyRepository.findOpenBySource(source.source_id)
    ]);
    const now = new Date();
    const recheckBefore = new Date(now.getTime() - this.configService.get('VACANCY_RECHECK_HOURS', { infer: true }) * HOUR_MS);
    const plan = planListingScan({ sourceId: source.source_id, positions, gaps: listing.gaps, known, open, now, recheckBefore });
    const result = await this.vacancyRepository.applyScan(plan);
    const written = [...result.created, ...result.updated];
    const extractIds = written.filter(vacancy => vacancy.stage === VacancyStageEnum.LISTED).map(vacancy => vacancy.vacancyId);

    await this.rememberNotPostings(source.source_id, listing);
    await this.pipelineEventsService.queueExtraction([...extractIds, ...plan.recheckIds], {
      sourceId: source.source_id,
      force: request.force
    });
    await this.pipelineEventsService.vacanciesClosed(result.closedIds);
    await this.sourceRepository.markScanned(source.source_id);

    if (positions.length === 0 && open.length > 0) {
      this.logger.warn({
        message: 'Listing has no positions, nothing closed',
        source_id: source.source_id,
        links: listing.links,
        open: open.length
      });
    } else if (listing.gaps.length > 0) {
      this.logger.warn({
        message: 'Listing is incomplete, nothing closed',
        source_id: source.source_id,
        gaps: listing.gaps,
        open: open.length,
        rechecked: plan.recheckIds.length
      });
    }

    const summary = {
      ...this.summary(source.source_id, SourceScanOutcomeEnum.SCANNED),
      pages: listing.pages,
      links: listing.links,
      positions: positions.length,
      reused: listing.reused,
      ignored: listing.ignoredURLs.length,
      created: result.created.length,
      skipped: written.filter(vacancy => vacancy.stage === VacancyStageEnum.SKIPPED).length,
      closed: result.closedIds.length,
      queued: extractIds.length + plan.recheckIds.length,
      unread: listing.unread ?? 0,
      gaps: listing.gaps
    };

    const { sourceId, ...counts } = summary;

    this.logger.log({ message: 'Source scanned', source_id: sourceId, ...counts });

    return summary;
  }

  /**
   * A summary with nothing counted
   *
   * @param {number} sourceId
   * @param {SourceScanOutcomeEnum} outcome
   *
   * @returns {ISourceScanSummary}
   */
  private summary(sourceId: number, outcome: SourceScanOutcomeEnum): ISourceScanSummary {
    return {
      sourceId,
      outcome,
      pages: 0,
      links: 0,
      positions: 0,
      reused: 0,
      ignored: 0,
      created: 0,
      skipped: 0,
      closed: 0,
      queued: 0,
      unread: 0,
      gaps: []
    };
  }
}
