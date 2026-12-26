import { setTimeout as sleep } from 'node:timers/promises';

import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { LLMProviderEnum, OutOfFundsProviderEnum, SourceCandidateStatusEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { boardIdentity, parseATSBoard } from '../../ats/helpers/a-t-s-board.helper.js';
import type { IATSBoard } from '../../ats/interfaces/a-t-s-board.interface.js';
import type { IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';
import { OUT_OF_FUNDS_ERROR_CODES } from '../../billing/constants/out-of-funds.constants.js';
import { isOutOfFundsError, outOfFundsError } from '../../billing/helpers/out-of-funds-error.helper.js';
import { OutOfFundsService } from '../../billing/services/out-of-funds.service.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import type { IProfilePreferencesEntry } from '../../search/interfaces/profile-preferences-entry.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import { ATSListingService } from '../../search/services/a-t-s-listing.service.js';
import { ProfilePreferencesService } from '../../search/services/profile-preferences.service.js';
import { BraveSearchClient } from '../clients/brave-search.client.js';
import { DiscoveryStageEnum } from '../enums/discovery-stage.enum.js';
import { boardErrorCode } from '../helpers/board-error-code.helper.js';
import { buildDiscoverySteps, nextSteps } from '../helpers/discovery-query.helper.js';
import { positionExamples } from '../helpers/position-example.helper.js';
import { positionHash, preferencesHash } from '../helpers/position-hash.helper.js';
import { sourceBoardIdentities } from '../helpers/source-board-identities.helper.js';
import { sourceCandidateBoard } from '../helpers/source-candidate-board.helper.js';
import type { IDiscoveryProgress } from '../interfaces/discovery-progress.interface.js';
import type { IDiscoveryStep } from '../interfaces/discovery-step.interface.js';
import type { IDiscoveredBoard, IDiscoverySummary } from '../interfaces/discovery-summary.interface.js';
import type { IScreenedBoard } from '../interfaces/screened-board.interface.js';
import { SourceCandidateRepository } from '../repositories/source-candidate.repository.js';
import { BoardScreeningService } from './board-screening.service.js';
import { CandidateCardService } from './candidate-card.service.js';
import { DiscoveryPositionService } from './discovery-position.service.js';

/**
 * Pause between two web search queries
 *
 * @type {number}
 */
const QUERY_PAUSE_MS = 1000;

/**
 * Search errors after which no later query can succeed — the run stops
 *
 * @type {readonly string[]}
 */
const FATAL_SEARCH_CODES: readonly string[] = [
  'BRAVE_SEARCH_DISABLED',
  OUT_OF_FUNDS_ERROR_CODES[OutOfFundsProviderEnum.BRAVE],
  'BRAVE_SEARCH_UNAUTHORIZED',
  'BRAVE_SEARCH_RATE_LIMITED'
];

/**
 * What reading the boards of one system shares: the profiles, the dry-run switch, the progress
 */
interface IBoardCheck {
  /**
   * Preferences of every profile
   *
   * @var {readonly IProfilePreferencesEntry[]}
   */
  readonly profiles: readonly IProfilePreferencesEntry[];

  /**
   * True when nothing is stored
   *
   * @var {boolean}
   */
  readonly dryRun: boolean;

  /**
   * Boards read so far across the systems, and in all
   *
   * @var {{ done: number; total: number }}
   */
  readonly counter: { done: number; readonly total: number };

  /**
   * Told after every board
   *
   * @var {((progress: IDiscoveryProgress) => void) | undefined}
   */
  readonly onProgress?: (progress: IDiscoveryProgress) => void;
}

/**
 * Finds company boards on applicant tracking systems: web search queries built from the profiles, the result URLs
 * reduced to boards by code — no LLM, nothing of the search kept — each new board read once and stored as a candidate
 * with how many of its positions the profiles want by company and place. The owner decides which become sources
 */
@Injectable()
export class DiscoveryOrchestrator {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(DiscoveryOrchestrator.name);

  /**
   * @param {BraveSearchClient} braveSearchClient
   * @param {ATSListingService} atsListingService
   * @param {ProfilePreferencesService} profilePreferencesService
   * @param {BoardScreeningService} boardScreeningService
   * @param {CandidateCardService} candidateCardService
   * @param {DiscoveryPositionService} discoveryPositionService
   * @param {SourceCandidateRepository} sourceCandidateRepository
   * @param {SourceRepository} sourceRepository
   * @param {ConfigService<IEnv, true>} configService
   * @param {OutOfFundsService} [outOfFundsService]
   */
  constructor(
    private readonly braveSearchClient: BraveSearchClient,
    private readonly atsListingService: ATSListingService,
    private readonly profilePreferencesService: ProfilePreferencesService,
    private readonly boardScreeningService: BoardScreeningService,
    private readonly candidateCardService: CandidateCardService,
    private readonly discoveryPositionService: DiscoveryPositionService,
    private readonly sourceCandidateRepository: SourceCandidateRepository,
    private readonly sourceRepository: SourceRepository,
    private readonly configService: ConfigService<IEnv, true>,
    @Optional() private readonly outOfFundsService?: OutOfFundsService
  ) {}

  /**
   * True when the web search is configured
   *
   * @returns {boolean}
   */
  isEnabled(): boolean {
    return this.braveSearchClient.isEnabled();
  }

  /**
   * One discovery run: the next `DISCOVER_MAX_QUERIES` searches of the list, from where the last run stopped. The
   * position moves once the boards found are read, so a run that stops halfway sends its searches again and loses
   * nothing. A dry run reads the boards and stores nothing. The boards of each applicant tracking system are
   * read one after another, the systems side by side — every site still gets one request at a time. At the end cards
   * of the proposed boards never offered yet are queued, the most matching first, so that at most `DISCOVER_MAX_CARDS`
   * wait for the owner's decision; the rest get theirs from later runs
   *
   * @param {boolean} dryRun
   * @param {(progress: IDiscoveryProgress) => void} [onProgress] Told after every query and every board
   *
   * @throws {Error} `LLM_OUT_OF_FUNDS`, `BRAVE_SEARCH_DISABLED`, `BRAVE_SEARCH_OUT_OF_FUNDS`, `BRAVE_SEARCH_UNAUTHORIZED` or
   *   `BRAVE_SEARCH_RATE_LIMITED` — the run stops
   * @throws {Error} `PROFILE_PREFERENCES_INVALID` or a database error
   *
   * @returns {Promise<IDiscoverySummary>}
   */
  async discover(dryRun: boolean, onProgress?: (progress: IDiscoveryProgress) => void): Promise<IDiscoverySummary> {
    await this.assertLLMFunded();

    const profiles = await this.profilePreferencesService.findAll();
    const steps = buildDiscoverySteps(profiles);
    const position = await this.discoveryPositionService.read();
    const queries = nextSteps(steps, position, this.configService.get('DISCOVER_MAX_QUERIES', { infer: true }));
    const { boards, answered } = await this.searchBoards(queries, onProgress);
    const fresh = await this.newBoards(boards);
    const counter = { done: 0, total: fresh.length };
    const groups = [...Map.groupBy(fresh, board => board.kind).values()];
    const results = await Promise.allSettled(
      groups.map(async group => this.checkGroup(group, { profiles, dryRun, counter, ...(onProgress ? { onProgress } : {}) }))
    );
    const outOfFunds = results.find(result => result.status === 'rejected' && isOutOfFundsError(result.reason));

    if (outOfFunds?.status === 'rejected') {
      throw outOfFunds.reason;
    }

    const outcomes = results.flatMap(result => (result.status === 'fulfilled' ? result.value : []));
    const discovered = outcomes.filter(outcome => outcome !== undefined);
    const failed = fresh.length - discovered.length;
    const cards = dryRun ? 0 : await this.candidateCardService.queueCards();

    if (!dryRun && answered > 0) {
      await this.discoveryPositionService.store((position + queries.length) % steps.length);
    }

    const summary = { queries: queries.length, boards: boards.length, known: boards.length - fresh.length, failed, cards, discovered };

    this.logger.log({
      message: 'Discovery finished',
      dry_run: dryRun,
      queries: summary.queries,
      boards: summary.boards,
      known: summary.known,
      failed,
      proposed: discovered.filter(board => board.status === SourceCandidateStatusEnum.PROPOSED).length,
      cards
    });

    return summary;
  }

  /**
   * Stop the run before any web search when the LLM is Anthropic and its flag is set: the boards would be counted by
   * place only, and the queries to Brave spent for nothing
   *
   * @throws {Error} `LLM_OUT_OF_FUNDS` if the flag of Anthropic is set
   *
   * @returns {Promise<void>}
   */
  private async assertLLMFunded(): Promise<void> {
    if (this.configService.get('LLM_PROVIDER', { infer: true }) !== LLMProviderEnum.ANTHROPIC) {
      return;
    }

    const blocked = await this.outOfFundsService?.findOne(OutOfFundsProviderEnum.ANTHROPIC);

    if (blocked) {
      throw outOfFundsError(OutOfFundsProviderEnum.ANTHROPIC, blocked.reason);
    }
  }

  /**
   * Distinct boards among the results of every search, and how many searches were answered; a failed one is skipped,
   * unless no later one can succeed
   *
   * @param {readonly IDiscoveryStep[]} queries
   * @param {(progress: IDiscoveryProgress) => void} [onProgress]
   *
   * @throws {Error} `BRAVE_SEARCH_DISABLED`, `BRAVE_SEARCH_OUT_OF_FUNDS`, `BRAVE_SEARCH_UNAUTHORIZED` or `BRAVE_SEARCH_RATE_LIMITED`
   *
   * @returns {Promise<{ boards: IATSBoard[]; answered: number }>}
   */
  private async searchBoards(
    queries: readonly IDiscoveryStep[],
    onProgress?: (progress: IDiscoveryProgress) => void
  ): Promise<{ boards: IATSBoard[]; answered: number }> {
    const boards = new Map<string, IATSBoard>();
    let answered = 0;

    for (const [index, query] of queries.entries()) {
      if (index > 0) {
        await sleep(QUERY_PAUSE_MS);
      }

      const found = await this.searchQuery(query);

      answered += found ? 1 : 0;

      for (const board of found ?? []) {
        if (!boards.has(boardIdentity(board))) {
          boards.set(boardIdentity(board), board);
        }
      }

      onProgress?.({ stage: DiscoveryStageEnum.QUERY, done: index + 1, total: queries.length });
    }

    return { boards: [...boards.values()], answered };
  }

  /**
   * Boards among the results of one search; undefined when it failed
   *
   * @param {IDiscoveryStep} query
   *
   * @throws {Error} `BRAVE_SEARCH_DISABLED`, `BRAVE_SEARCH_OUT_OF_FUNDS`, `BRAVE_SEARCH_UNAUTHORIZED` or `BRAVE_SEARCH_RATE_LIMITED`
   *
   * @returns {Promise<IATSBoard[] | undefined>}
   */
  private async searchQuery(query: IDiscoveryStep): Promise<IATSBoard[] | undefined> {
    try {
      return (await this.braveSearchClient.search(query)).map(url => parseATSBoard(url)).filter(board => board !== undefined);
    } catch (error) {
      const message = (error as Error).message;

      if (FATAL_SEARCH_CODES.some(code => message.startsWith(`${code}:`))) {
        throw error;
      }

      this.logger.warn({ message: 'Search query failed', reason: message });

      return undefined;
    }
  }

  /**
   * Boards that are neither a source nor a candidate, compared by `boardIdentity` — a Comeet board under another slug
   * is the same board. A known candidate is checked again by `CandidateCheckOrchestrator`, never here
   *
   * @param {readonly IATSBoard[]} boards
   *
   * @returns {Promise<IATSBoard[]>}
   */
  private async newBoards(boards: readonly IATSBoard[]): Promise<IATSBoard[]> {
    const [sources, candidates] = await Promise.all([this.sourceRepository.findAll(), this.sourceCandidateRepository.findAll()]);
    const sourceBoards = sourceBoardIdentities(sources);
    const candidateBoards = new Set(candidates.map(row => boardIdentity(sourceCandidateBoard(row))));

    return boards.filter(board => !sourceBoards.has(boardIdentity(board)) && !candidateBoards.has(boardIdentity(board)));
  }

  /**
   * The positions of a board the profiles want, their role and level read by the LLM; when the LLM fails, the board is
   * counted by company and place only — a board is never lost to an LLM error, but a refusal for money stops the run
   *
   * @param {IATSBoard} board
   * @param {IScreenedBoard} screened
   * @param {readonly IProfilePreferencesEntry[]} profiles
   *
   * @throws {Error} `LLM_OUT_OF_FUNDS` if the Anthropic API refused for money
   *
   * @returns {Promise<readonly IATSPosition[]>}
   */
  private async wantedPositions(
    board: IATSBoard,
    screened: IScreenedBoard,
    profiles: readonly IProfilePreferencesEntry[]
  ): Promise<readonly IATSPosition[]> {
    const { company, passing } = screened;

    try {
      return await this.atsListingService.passingRoles(board, { company, positions: passing }, company, profiles);
    } catch (error) {
      if (isOutOfFundsError(error)) {
        throw error;
      }

      this.logger.warn({
        message: 'Board roles not read, counted by place only',
        kind: board.kind,
        board: board.board,
        reason: (error as Error).message
      });

      return passing;
    }
  }

  /**
   * Read the boards of one applicant tracking system one after another; a board not read is `undefined` and
   * stored as `unread` for the daily check, and so are the rest once the system refuses the crawler. A refusal of a paid
   * API for money stops the group
   *
   * @param {readonly IATSBoard[]} group
   * @param {IBoardCheck} check
   *
   * @throws {Error} `LLM_OUT_OF_FUNDS` or `BRAVE_SEARCH_OUT_OF_FUNDS`
   *
   * @returns {Promise<(IDiscoveredBoard | undefined)[]>}
   */
  private async checkGroup(group: readonly IATSBoard[], check: IBoardCheck): Promise<(IDiscoveredBoard | undefined)[]> {
    const outcomes: (IDiscoveredBoard | undefined)[] = [];

    for (const [index, board] of group.entries()) {
      try {
        outcomes.push(await this.checkBoard(board, check));
      } catch (error) {
        if (isOutOfFundsError(error)) {
          throw error;
        }

        outcomes.push(undefined);
        this.logger.debug({ message: 'Board not read', kind: board.kind, board: board.board, reason: (error as Error).message });

        if (!check.dryRun) {
          await this.sourceCandidateRepository.createUnread(board, boardErrorCode(error));
        }

        if (error instanceof CrawlError && error.code === CrawlErrorCodeEnum.SOURCE_BLOCKED) {
          await this.leaveForDailyCheck(group.slice(index + 1), check);

          return outcomes;
        }
      }

      check.counter.done++;
      check.onProgress?.({
        stage: DiscoveryStageEnum.BOARD,
        done: check.counter.done,
        total: check.counter.total,
        board: `${board.kind} ${board.board}`
      });
    }

    return outcomes;
  }

  /**
   * Store the boards left when their system refused the crawler — the daily check reads them
   *
   * @param {readonly IATSBoard[]} boards
   * @param {IBoardCheck} check
   *
   * @returns {Promise<void>}
   */
  private async leaveForDailyCheck(boards: readonly IATSBoard[], check: IBoardCheck): Promise<void> {
    this.logger.warn({ message: 'Discovery stopped by the system', kind: boards[0]?.kind, skipped: boards.length });

    for (const board of check.dryRun ? [] : boards) {
      await this.sourceCandidateRepository.createUnread(board, CrawlErrorCodeEnum.SOURCE_BLOCKED);
    }
  }

  /**
   * Read a board, count the positions the profiles want and store the candidate, with the positions the LLM has read —
   * the daily check does not ask about them again
   *
   * @param {IATSBoard} board
   * @param {IBoardCheck} check
   *
   * @throws {CrawlError} If the board was not read
   * @throws {Error} `ATS_RESPONSE_INVALID` if its answer does not match the schema
   *
   * @returns {Promise<IDiscoveredBoard>}
   */
  private async checkBoard(board: IATSBoard, check: IBoardCheck): Promise<IDiscoveredBoard> {
    const screened = await this.boardScreeningService.screen(board, check.profiles);
    const wanted = await this.wantedPositions(board, screened, check.profiles);
    const matching = wanted.length;
    const status = matching > 0 ? SourceCandidateStatusEnum.PROPOSED : SourceCandidateStatusEnum.EMPTY;
    const discovered = {
      kind: board.kind,
      board: board.board,
      company: screened.company,
      positions: screened.positions,
      matching,
      unknown: screened.unknown,
      status
    };

    if (check.dryRun) {
      return discovered;
    }

    const row = await this.sourceCandidateRepository.upsert({
      source_candidate_ats_kind: board.kind,
      source_candidate_ats_region: board.region,
      source_candidate_board: board.board,
      source_candidate_company: screened.company,
      source_candidate_status: status,
      source_candidate_positions: discovered.positions,
      source_candidate_matching: matching,
      source_candidate_unknown: screened.unknown,
      source_candidate_examples: positionExamples(wanted),
      source_candidate_read_hashes: screened.passing.map(position => positionHash(position)),
      source_candidate_preferences_hash: preferencesHash(check.profiles)
    });

    this.logger.debug({ message: 'Board checked', candidate_id: row.source_candidate_id, kind: board.kind, status, matching });

    return { ...discovered, candidateId: row.source_candidate_id };
  }
}
