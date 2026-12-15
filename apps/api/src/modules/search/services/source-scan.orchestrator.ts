import { randomInt } from 'node:crypto';

import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';

import { JobNameEnum, SourceStatusEnum, VacancyStageEnum, isUnlistedFetchMode } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import { RequestContextService } from '../../logging/services/request-context.service.js';
import { vacancyDedupKey } from '../../vacancies/helpers/vacancy-key.helper.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { SourceScanOutcomeEnum } from '../enums/source-scan-outcome.enum.js';
import { listingSkipReason } from '../helpers/listing-filter.helper.js';
import { listingReading } from '../helpers/listing-memory.helper.js';
import { planListingScan } from '../helpers/listing-scan.helper.js';
import type { IListingExtraction } from '../interfaces/listing-extraction.interface.js';
import type { IListingReader } from '../interfaces/listing-reader.interface.js';
import type { IScanSourceJob } from '../interfaces/scan-source-job.interface.js';
import type { IScanSourceRequest } from '../interfaces/scan-source-request.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import type { ISourceScanSummary } from '../interfaces/source-scan-summary.interface.js';
import { ListingLinkRepository } from '../repositories/listing-link.repository.js';
import { SourceRepository } from '../repositories/source.repository.js';
import { ListingReaderRegistry } from './listing-reader.registry.js';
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
 * Scans the sources: the reader of the source fetches its listing politely — a refusal of the site stops the source —
 * and reads it with the LLM; then the positions no profile searches for are dropped by code, the vacancies written, the
 * new ones queued for extraction and the owner told about the vacancies they heard of that are gone. How a listing is
 * fetched and read is the reader's (`ListingReaderRegistry`): a career page, a board, a feed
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
   * @param {ListingReaderRegistry} listingReaderRegistry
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
    private readonly listingReaderRegistry: ListingReaderRegistry,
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
   * Queue a scan of every scannable source, each shifted by a random delay up to `SEARCH_JITTER_MS`; a source
   * whose scan is still waiting is not queued twice
   *
   * @returns {Promise<number>} The number of sources queued
   */
  async queueScans(): Promise<number> {
    const sources = await this.sourceRepository.findScannable();
    const jitterMs = this.configService.get('SEARCH_JITTER_MS', { infer: true });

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

    if (isUnlistedFetchMode(source.source_fetch_mode)) {
      this.logger.debug({ message: 'Source without a listing not scanned', source_id: source.source_id });

      return this.summary(source.source_id, SourceScanOutcomeEnum.SKIPPED);
    }

    if (!request.force && (!source.source_is_active || source.source_status !== SourceStatusEnum.OK)) {
      this.logger.debug({ message: 'Source not scanned', source_id: source.source_id, status: source.source_status });

      return this.summary(source.source_id, SourceScanOutcomeEnum.SKIPPED);
    }

    const reader = this.listingReaderRegistry.findOne(source.source_fetch_mode);
    const fetched = await this.fetchListing(source, async () => reader.fetch(source));

    if (fetched === undefined) {
      return this.summary(source.source_id, SourceScanOutcomeEnum.BLOCKED);
    }

    return this.processListing(source, request, reader, fetched);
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
   * Store the links of a listing that are not vacancies of the source: the ones the LLM did not take for job postings,
   * and the positions it read on this scan that are duplicates of other vacancies, with their reading. The stored
   * duplicates taken from the memory on this scan are kept while they still are duplicates. A listing seen whole forgets
   * the links gone from it, an empty one forgets nothing. A failure costs only an LLM reading of the links on the next
   * scan, so it is logged and the scan goes on
   *
   * @param {number} sourceId
   * @param {IListingExtraction} listing
   * @param {readonly string[]} duplicateURLs URLs of the positions that did not become vacancies of the source
   *
   * @returns {Promise<void>}
   */
  private async rememberLinks(sourceId: number, listing: IListingExtraction, duplicateURLs: readonly string[]): Promise<void> {
    const duplicates = new Set(duplicateURLs);
    const positions = new Map(listing.positions.map(position => [position.url, position]));

    try {
      await this.listingLinkRepository.replaceForSource({
        sourceId,
        notPostings: listing.notPostings,
        duplicates: listing.readLinks.flatMap(link => {
          const position = duplicates.has(link.url) ? positions.get(link.url) : undefined;

          return position ? [{ ...link, reading: listingReading(position) }] : [];
        }),
        keptURLs: [...listing.ignoredURLs, ...listing.rememberedURLs.filter(url => duplicates.has(url))],
        forget: listing.gaps.length === 0 && listing.links > 0
      });
    } catch (error) {
      this.logger.warn({ message: 'Links that are not vacancies not stored', source_id: sourceId, reason: (error as Error).message });
    }
  }

  /**
   * Fetch the listing through the reader of the source; a refusal that stops the source marks it, tells the owner and
   * yields nothing
   *
   * @param {SourceRowType} source
   * @param {() => Promise<TListing>} fetch
   *
   * @template TListing
   *
   * @throws {CrawlError} If the listing was not fetched for another reason — the source keeps its status
   * @throws {Error} `SOURCE_URL_NOT_ATS`, `ATS_RESPONSE_INVALID` or `FEED_INVALID` — the source is marked failed; any other error is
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
   * Read, screen and write the positions of a fetched listing, queue what follows; a failure marks the source. A source
   * switched off meanwhile is left as it is
   *
   * @param {SourceRowType} source
   * @param {IScanSourceRequest} request
   * @param {IListingReader<TFetched>} reader
   * @param {TFetched} fetched
   *
   * @template TFetched
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID`, `PROFILE_PREFERENCES_INVALID` or a transient LLM / database error
   *
   * @returns {Promise<ISourceScanSummary>}
   */
  private async processListing<TFetched>(
    source: SourceRowType,
    request: IScanSourceRequest,
    reader: IListingReader<TFetched>,
    fetched: TFetched
  ): Promise<ISourceScanSummary> {
    if (await this.isSwitchedOff(request)) {
      this.logger.debug({ message: 'Source switched off during its scan', source_id: source.source_id });

      return this.summary(source.source_id, SourceScanOutcomeEnum.SKIPPED);
    }

    try {
      return await this.writeListing(source, request, reader, fetched);
    } catch (error) {
      await this.sourceRepository.markFailed(source.source_id, (error as Error).message);

      throw error;
    }
  }

  /**
   * Read the listing with the profiles, screen and write its positions, queue what follows; the open vacancies of the
   * source it no longer shows are closed only when its reader says the listing is whole
   *
   * @param {SourceRowType} source
   * @param {IScanSourceRequest} request
   * @param {IListingReader<TFetched>} reader
   * @param {TFetched} fetched
   *
   * @template TFetched
   *
   * @returns {Promise<ISourceScanSummary>}
   */
  private async writeListing<TFetched>(
    source: SourceRowType,
    request: IScanSourceRequest,
    reader: IListingReader<TFetched>,
    fetched: TFetched
  ): Promise<ISourceScanSummary> {
    const [profiles, open] = await Promise.all([
      this.profilePreferencesService.findAll(),
      reader.closesUnseen ? this.vacancyRepository.findOpenBySource(source.source_id) : []
    ]);
    const listing = await reader.read(
      { source, request, profiles, hasOpenVacancies: open.length > 0, isSwitchedOff: async () => this.isSwitchedOff(request) },
      fetched
    );
    const positions = listing.positions.map(position => ({ ...position, skipReason: listingSkipReason(position, profiles) }));
    const known = await this.vacancyRepository.findKnown(
      positions.map(position => position.url),
      positions.map(position => vacancyDedupKey(position.company, position.title))
    );
    const now = new Date();
    const recheckBefore = new Date(now.getTime() - this.configService.get('VACANCY_RECHECK_MS', { infer: true }));
    const plan = planListingScan({ sourceId: source.source_id, positions, gaps: listing.gaps, known, open, now, recheckBefore });
    const result = await this.vacancyRepository.applyScan(plan);
    const written = [...result.created, ...result.updated];
    const extractIds = written.filter(vacancy => vacancy.stage === VacancyStageEnum.LISTED).map(vacancy => vacancy.vacancyId);

    await this.rememberLinks(source.source_id, listing, plan.duplicateURLs);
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
