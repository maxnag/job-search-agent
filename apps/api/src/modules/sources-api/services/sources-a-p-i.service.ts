import { BadRequestException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import {
  type ISourceAddAnswer,
  type ISourceCandidateDecisionAnswer,
  type ISourceCandidateItem,
  type ISourceListItem,
  type ISourceUpdateAnswer,
  type SourceCandidateDecisionEnum,
  type SourceCandidateSortEnum,
  type SourceCandidateStatusEnum,
  type SourceSortEnum,
  isUnlistedFetchMode
} from '@job-agent/shared';

import type { ISortRequest } from '../../../common/interfaces/sort-request.interface.js';
import { boardURL } from '../../ats/helpers/a-t-s-board.helper.js';
import { SourceCandidateRepository } from '../../discovery/repositories/source-candidate.repository.js';
import { SourceCandidateService } from '../../discovery/services/source-candidate.service.js';
import { QueueAddLimitService } from '../../redis/services/queue-add-limit.service.js';
import { SourceRegistrationErrorCodeEnum } from '../../search/enums/source-registration-error-code.enum.js';
import { SourceRegistrationError } from '../../search/errors/source-registration.error.js';
import type { ISourceRegistrationResult } from '../../search/interfaces/source-registration.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import { SourceRegistrationService } from '../../search/services/source-registration.service.js';
import { SourceScanOrchestrator } from '../../search/services/source-scan.orchestrator.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { SourcesAPIErrorCodeEnum } from '../enums/sources-a-p-i-error-code.enum.js';
import type { ISourceListFilter } from '../interfaces/source-list-filter.interface.js';
import { SourceListRepository } from '../repositories/source-list.repository.js';
import type { SourceAddBodyType } from '../schemas/source-add-body.schema.js';
import type { SourceUpdateBodyType } from '../schemas/source-update-body.schema.js';

/**
 * What the web UI reads and writes about the sources: the list, the discovery candidates, a new career page,
 * the switch of a source
 */
@Injectable()
export class SourcesAPIService {
  /**
   * Logger of the service
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(SourcesAPIService.name);

  /**
   * @param {SourceRegistrationService} sourceRegistrationService
   * @param {SourceScanOrchestrator} sourceScanOrchestrator
   * @param {SourceCandidateService} sourceCandidateService
   * @param {PipelineEventsService} pipelineEventsService
   * @param {SourceListRepository} sourceListRepository
   * @param {SourceCandidateRepository} sourceCandidateRepository
   * @param {SourceRepository} sourceRepository
   * @param {VacancyRepository} vacancyRepository
   * @param {QueueAddLimitService} queueAddLimit
   */
  constructor(
    private readonly sourceRegistrationService: SourceRegistrationService,
    private readonly sourceScanOrchestrator: SourceScanOrchestrator,
    private readonly sourceCandidateService: SourceCandidateService,
    private readonly pipelineEventsService: PipelineEventsService,
    private readonly sourceListRepository: SourceListRepository,
    private readonly sourceCandidateRepository: SourceCandidateRepository,
    private readonly sourceRepository: SourceRepository,
    private readonly vacancyRepository: VacancyRepository,
    private readonly queueAddLimit: QueueAddLimitService
  ) {}

  /**
   * Every source the filter selects, in the order asked for
   *
   * @param {ISourceListFilter} filter
   * @param {ISortRequest<SourceSortEnum>} request
   *
   * @returns {Promise<ISourceListItem[]>}
   */
  async findAll(filter: ISourceListFilter, request: ISortRequest<SourceSortEnum>): Promise<ISourceListItem[]> {
    const rows = await this.sourceListRepository.findAll(filter, request);

    return rows.map(row => ({
      source_id: row.sourceId,
      name: row.name,
      url: row.url,
      fetch_mode: row.fetchMode,
      is_active: row.isActive,
      status: row.status,
      last_scan_at: row.lastScanAt?.toISOString() ?? null,
      last_error: row.lastError,
      last_vacancy_at: row.lastVacancyAt?.toISOString() ?? null,
      vacancies: row.vacancies,
      open_vacancies: row.openVacancies,
      fit: row.fit,
      almost: row.almost,
      is_viewed: row.isViewed
    }));
  }

  /**
   * The boards the discovery found, in the order asked for
   *
   * @param {ISortRequest<SourceCandidateSortEnum>} request
   * @param {SourceCandidateStatusEnum} [status]
   *
   * @returns {Promise<ISourceCandidateItem[]>}
   */
  async findCandidates(
    request: ISortRequest<SourceCandidateSortEnum>,
    status?: SourceCandidateStatusEnum
  ): Promise<ISourceCandidateItem[]> {
    const rows = await this.sourceListRepository.findCandidates(request, status);

    return rows.map(row => ({
      source_candidate_id: row.sourceCandidateId,
      ats_kind: row.atsKind,
      board: row.board,
      board_url: boardURL({ kind: row.atsKind, board: row.board, region: row.atsRegion }),
      company: row.company,
      status: row.status,
      positions: row.positions,
      matching: row.matching,
      unknown: row.unknown,
      examples: row.examples,
      checked_at: row.checkedAt.toISOString(),
      notified_at: row.notifiedAt?.toISOString() ?? null,
      source: row.sourceId === null || row.sourceName === null ? null : { source_id: row.sourceId, name: row.sourceName },
      is_viewed: row.isViewed
    }));
  }

  /**
   * Decide about a candidate as a button of its Telegram card does: *add* makes the board a source and queues its first
   * scan, *ignore* never offers it again
   *
   * @param {number} sourceCandidateId
   * @param {SourceCandidateDecisionEnum} decision
   *
   * @throws {NotFoundException} `SOURCE_CANDIDATE_NOT_FOUND` if there is no such candidate
   *
   * @returns {Promise<ISourceCandidateDecisionAnswer>}
   */
  async decide(sourceCandidateId: number, decision: SourceCandidateDecisionEnum): Promise<ISourceCandidateDecisionAnswer> {
    const status = await this.sourceCandidateService.decide(sourceCandidateId, decision);

    if (status === undefined) {
      throw new NotFoundException({
        code: SourcesAPIErrorCodeEnum.SOURCE_CANDIDATE_NOT_FOUND,
        message: `There is no source candidate ${sourceCandidateId}`
      });
    }

    const candidate = await this.sourceCandidateRepository.findOne(sourceCandidateId);

    return { status, source_id: candidate?.source_id ?? null };
  }

  /**
   * Add a source by its link, as `sources:add` does, and queue the first scan of a new one; when Redis
   * does not take the scan in time, the answer says it is not queued — the schedule scans the source anyway
   *
   * @param {SourceAddBodyType} body
   *
   * @throws {BadRequestException} `SOURCE_URL_INVALID` if the link is not an http(s) URL
   * @throws {UnprocessableEntityException} `SOURCE_BOARD_UNREADABLE` if a board was not read, `SOURCE_PAGE_UNREADABLE` if
   * a page did not answer 200 — nothing is added
   *
   * @returns {Promise<ISourceAddAnswer>}
   */
  async create(body: SourceAddBodyType): Promise<ISourceAddAnswer> {
    const result = await this.register(body);
    const sourceId = result.source.source_id;
    const scanQueued =
      result.created &&
      (await this.queueAddLimit.run(async () => this.sourceScanOrchestrator.queueScan(sourceId), { source_id: sourceId }));

    return {
      created: result.created,
      scan_queued: scanQueued,
      source: {
        source_id: sourceId,
        name: result.source.source_name,
        url: result.source.source_url,
        fetch_mode: result.source.source_fetch_mode
      },
      board: result.board ?? null,
      positions: result.positions ?? null,
      entries: result.entries ?? null,
      passing: result.passing ?? null,
      located: result.located ?? null,
      similar: (result.similar ?? []).map(other => ({ source_id: other.source_id, name: other.source_name, url: other.source_url })),
      looks_like_posting: result.looksLikePosting ?? false
    };
  }

  /**
   * Switch a source on or off. A source switched on is scanned by the schedule, which queues its waiting vacancies
   * again; a source without a listing — a sender of job alerts, the vacancies added by hand — has no scan, so its
   * waiting vacancies are queued here
   *
   * @param {number} sourceId
   * @param {SourceUpdateBodyType} body
   *
   * @throws {NotFoundException} `SOURCE_NOT_FOUND` if there is no such source
   *
   * @returns {Promise<ISourceUpdateAnswer>}
   */
  async update(sourceId: number, body: SourceUpdateBodyType): Promise<ISourceUpdateAnswer> {
    const source = await this.sourceRepository.setActive(sourceId, body.isActive);

    if (!source) {
      throw new NotFoundException({ code: SourcesAPIErrorCodeEnum.SOURCE_NOT_FOUND, message: `There is no source ${sourceId}` });
    }

    if (source.source_is_active && isUnlistedFetchMode(source.source_fetch_mode)) {
      const listedIds = await this.vacancyRepository.findListedIds(sourceId);

      await this.queueAddLimit.run(async () => this.pipelineEventsService.queueExtraction(listedIds), { source_id: sourceId });
    }

    this.logger.log({ message: 'Source switched', source_id: sourceId, is_active: source.source_is_active });

    return { source_id: source.source_id, is_active: source.source_is_active };
  }

  /**
   * Register the link, the failures of the registration turned into answers with a code
   *
   * @param {SourceAddBodyType} body
   *
   * @throws {BadRequestException} `SOURCE_URL_INVALID` if the link is not an http(s) URL
   * @throws {UnprocessableEntityException} `SOURCE_BOARD_UNREADABLE` if a board was not read, `SOURCE_PAGE_UNREADABLE` if
   * a page did not answer 200
   *
   * @returns {Promise<ISourceRegistrationResult>}
   */
  private async register(body: SourceAddBodyType): Promise<ISourceRegistrationResult> {
    try {
      return await this.sourceRegistrationService.add({ url: body.url, name: body.name });
    } catch (error) {
      if (!(error instanceof SourceRegistrationError)) {
        throw error;
      }

      if (error.code === SourceRegistrationErrorCodeEnum.SOURCE_URL_INVALID) {
        throw new BadRequestException({ code: SourcesAPIErrorCodeEnum.SOURCE_URL_INVALID, message: 'The link is not an http(s) URL' });
      }

      if (error.code === SourceRegistrationErrorCodeEnum.SOURCE_PAGE_UNREADABLE) {
        this.logger.warn({ message: 'Page not read, source not added', error: error.message });

        throw new UnprocessableEntityException(
          { code: SourcesAPIErrorCodeEnum.SOURCE_PAGE_UNREADABLE, message: `The page was not read: ${error.detail}` },
          { cause: error }
        );
      }

      this.logger.warn({ message: 'Board not read, source not added', error: error.message });

      throw new UnprocessableEntityException(
        { code: SourcesAPIErrorCodeEnum.SOURCE_BOARD_UNREADABLE, message: 'The board was not read' },
        { cause: error }
      );
    }
  }
}
