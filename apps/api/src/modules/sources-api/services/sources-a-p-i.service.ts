import { BadRequestException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import type {
  ISourceAddAnswer,
  ISourceCandidateDecisionAnswer,
  ISourceCandidateItem,
  ISourceListItem,
  SourceCandidateDecisionEnum,
  SourceCandidateSortEnum,
  SourceCandidateStatusEnum,
  SourceSortEnum
} from '@job-agent/shared';

import type { ISortRequest } from '../../../common/interfaces/sort-request.interface.js';
import { boardURL } from '../../ats/helpers/a-t-s-board.helper.js';
import { SourceCandidateRepository } from '../../discovery/repositories/source-candidate.repository.js';
import { SourceCandidateService } from '../../discovery/services/source-candidate.service.js';
import { SourceRegistrationErrorCodeEnum } from '../../search/enums/source-registration-error-code.enum.js';
import { SourceRegistrationError } from '../../search/errors/source-registration.error.js';
import type { ISourceRegistrationResult } from '../../search/interfaces/source-registration.interface.js';
import { SourceRegistrationService } from '../../search/services/source-registration.service.js';
import { SourceScanOrchestrator } from '../../search/services/source-scan.orchestrator.js';
import { SourcesAPIErrorCodeEnum } from '../enums/sources-a-p-i-error-code.enum.js';
import type { ISourceListFilter } from '../interfaces/source-list-filter.interface.js';
import { SourceListRepository } from '../repositories/source-list.repository.js';
import type { SourceAddBodyType } from '../schemas/source-add-body.schema.js';

/**
 * What the web UI reads and writes about the sources: the list, the discovery candidates, a new career page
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
   * @param {SourceListRepository} sourceListRepository
   * @param {SourceCandidateRepository} sourceCandidateRepository
   */
  constructor(
    private readonly sourceRegistrationService: SourceRegistrationService,
    private readonly sourceScanOrchestrator: SourceScanOrchestrator,
    private readonly sourceCandidateService: SourceCandidateService,
    private readonly sourceListRepository: SourceListRepository,
    private readonly sourceCandidateRepository: SourceCandidateRepository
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
      board_url: boardURL({ kind: row.atsKind, board: row.board }),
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
   * Add a source by its link, as `sources:add` does, and queue the first scan of a new one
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

    if (result.created) {
      await this.sourceScanOrchestrator.queueScan(result.source.source_id);
    }

    return {
      created: result.created,
      scan_queued: result.created,
      source: {
        source_id: result.source.source_id,
        name: result.source.source_name,
        url: result.source.source_url,
        fetch_mode: result.source.source_fetch_mode
      },
      board: result.board ?? null,
      positions: result.positions ?? null,
      passing: result.passing ?? null,
      located: result.located ?? null,
      similar: (result.similar ?? []).map(other => ({ source_id: other.source_id, name: other.source_name, url: other.source_url })),
      looks_like_posting: result.looksLikePosting ?? false
    };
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
