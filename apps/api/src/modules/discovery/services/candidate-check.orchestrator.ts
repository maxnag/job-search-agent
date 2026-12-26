import { Injectable, Logger } from '@nestjs/common';

import { SourceCandidateStatusEnum } from '@job-agent/shared';

import { boardIdentity } from '../../ats/helpers/a-t-s-board.helper.js';
import type { IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';
import { isOutOfFundsError } from '../../billing/helpers/out-of-funds-error.helper.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import type { IProfilePreferencesEntry } from '../../search/interfaces/profile-preferences-entry.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import { ATSListingService } from '../../search/services/a-t-s-listing.service.js';
import { ProfilePreferencesService } from '../../search/services/profile-preferences.service.js';
import { DiscoveryStageEnum } from '../enums/discovery-stage.enum.js';
import { boardErrorCode } from '../helpers/board-error-code.helper.js';
import { positionExamples } from '../helpers/position-example.helper.js';
import { positionHash, preferencesHash } from '../helpers/position-hash.helper.js';
import { sourceBoardIdentities } from '../helpers/source-board-identities.helper.js';
import { sourceCandidateBoard } from '../helpers/source-candidate-board.helper.js';
import type { ICandidateCheckSummary } from '../interfaces/candidate-check-summary.interface.js';
import type { IDiscoveryProgress } from '../interfaces/discovery-progress.interface.js';
import type { IDiscoveredBoard } from '../interfaces/discovery-summary.interface.js';
import type { IScreenedBoard } from '../interfaces/screened-board.interface.js';
import type { SourceCandidateRowType } from '../interfaces/source-candidate-row.interface.js';
import { SourceCandidateRepository } from '../repositories/source-candidate.repository.js';
import { BoardScreeningService } from './board-screening.service.js';
import { CandidateCardService } from './candidate-card.service.js';

/**
 * What the groups of one check share: its settings, and the counts they add to
 */
interface ICandidateCheckRun {
  /**
   * Preferences of every profile
   *
   * @var {readonly IProfilePreferencesEntry[]}
   */
  readonly profiles: readonly IProfilePreferencesEntry[];

  /**
   * Fingerprint of the preferences
   *
   * @var {string}
   */
  readonly preferencesHash: string;

  /**
   * True when nothing is stored
   *
   * @var {boolean}
   */
  readonly dryRun: boolean;

  /**
   * Boards with a fitting position now
   *
   * @var {IDiscoveredBoard[]}
   */
  readonly proposed: IDiscoveredBoard[];

  /**
   * Candidates in all, tried, read, failed and skipped, and positions the LLM was asked about
   *
   * @var {{ total: number; done: number; read: number; failed: number; skipped: number; asked: number }}
   */
  readonly counter: { readonly total: number; done: number; read: number; failed: number; skipped: number; asked: number };

  /**
   * Told after every board
   *
   * @var {((progress: IDiscoveryProgress) => void) | undefined}
   */
  readonly onProgress: ((progress: IDiscoveryProgress) => void) | undefined;
}

/**
 * Reads again the known boards with no fitting position and the ones not read yet, through the APIs of their systems —
 * no web search. Code screens every position each time; the LLM reads only the titles it has not read under the same
 * preferences. A board with a fitting position is proposed to the owner
 */
@Injectable()
export class CandidateCheckOrchestrator {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(CandidateCheckOrchestrator.name);

  /**
   * @param {BoardScreeningService} boardScreeningService
   * @param {ATSListingService} atsListingService
   * @param {ProfilePreferencesService} profilePreferencesService
   * @param {SourceCandidateRepository} sourceCandidateRepository
   * @param {SourceRepository} sourceRepository
   * @param {CandidateCardService} candidateCardService
   */
  constructor(
    private readonly boardScreeningService: BoardScreeningService,
    private readonly atsListingService: ATSListingService,
    private readonly profilePreferencesService: ProfilePreferencesService,
    private readonly sourceCandidateRepository: SourceCandidateRepository,
    private readonly sourceRepository: SourceRepository,
    private readonly candidateCardService: CandidateCardService
  ) {}

  /**
   * One check of every candidate that waits for a fitting position. The boards of each system are read one after
   * another, the systems side by side. The cards of the boards proposed are queued even when the check stops halfway —
   * a proposed board is not checked again
   *
   * @param {boolean} dryRun Read and judge, store nothing
   * @param {(progress: IDiscoveryProgress) => void} [onProgress] Told after every board
   *
   * @throws {Error} `LLM_OUT_OF_FUNDS` if the Anthropic API refused for money
   * @throws {Error} `PROFILE_PREFERENCES_INVALID` or a database error
   *
   * @returns {Promise<ICandidateCheckSummary>}
   */
  async check(dryRun: boolean, onProgress?: (progress: IDiscoveryProgress) => void): Promise<ICandidateCheckSummary> {
    const profiles = await this.profilePreferencesService.findAll();
    const candidates = await this.checkable();
    const run: ICandidateCheckRun = {
      profiles,
      preferencesHash: preferencesHash(profiles),
      dryRun,
      proposed: [],
      counter: { total: candidates.length, done: 0, read: 0, failed: 0, skipped: 0, asked: 0 },
      onProgress
    };
    const groups = [...Map.groupBy(candidates, candidate => candidate.source_candidate_ats_kind).values()];
    const results = await Promise.allSettled(groups.map(async group => this.checkGroup(group, run)));
    const cards = dryRun ? 0 : await this.candidateCardService.queueCards();
    const { total, read, asked, failed, skipped } = run.counter;

    this.logger.log({
      message: 'Candidates checked',
      dry_run: dryRun,
      boards: total,
      read,
      asked,
      failed,
      skipped,
      proposed: run.proposed.length,
      cards
    });

    const stopped = results.find(result => result.status === 'rejected');

    if (stopped) {
      throw stopped.reason;
    }

    return { boards: total, read, asked, failed, skipped, cards, proposed: run.proposed };
  }

  /**
   * Candidates to check, but for the boards that became sources another way
   *
   * @returns {Promise<SourceCandidateRowType[]>}
   */
  private async checkable(): Promise<SourceCandidateRowType[]> {
    const [candidates, sources] = await Promise.all([this.sourceCandidateRepository.findCheckable(), this.sourceRepository.findAll()]);
    const sourceBoards = sourceBoardIdentities(sources);

    return candidates.filter(candidate => !sourceBoards.has(boardIdentity(sourceCandidateBoard(candidate))));
  }

  /**
   * Check the candidates of one system one after another; once the system refuses the crawler, the rest wait for the
   * next check
   *
   * @param {readonly SourceCandidateRowType[]} group
   * @param {ICandidateCheckRun} run
   *
   * @throws {Error} `LLM_OUT_OF_FUNDS` or a database error
   *
   * @returns {Promise<void>}
   */
  private async checkGroup(group: readonly SourceCandidateRowType[], run: ICandidateCheckRun): Promise<void> {
    for (const [index, candidate] of group.entries()) {
      const isBlocked = await this.checkCandidate(candidate, run);

      run.counter.done++;
      run.onProgress?.({
        stage: DiscoveryStageEnum.BOARD,
        done: run.counter.done,
        total: run.counter.total,
        board: `${candidate.source_candidate_ats_kind} ${candidate.source_candidate_board}`
      });

      if (isBlocked) {
        const skipped = group.length - index - 1;

        run.counter.skipped += skipped;
        this.logger.warn({ message: 'Candidate check stopped by the system', kind: candidate.source_candidate_ats_kind, skipped });

        return;
      }
    }
  }

  /**
   * Read a candidate and judge what is new on it
   *
   * @param {SourceCandidateRowType} candidate
   * @param {ICandidateCheckRun} run
   *
   * @throws {Error} `LLM_OUT_OF_FUNDS` or a database error
   *
   * @returns {Promise<boolean>} True when the system refused the crawler
   */
  private async checkCandidate(candidate: SourceCandidateRowType, run: ICandidateCheckRun): Promise<boolean> {
    let screened: IScreenedBoard;

    try {
      screened = await this.boardScreeningService.screen(sourceCandidateBoard(candidate), run.profiles);
    } catch (error) {
      return this.boardNotRead(candidate, error, run);
    }

    const wanted = await this.wantedPositions(candidate, screened, run);

    if (wanted) {
      run.counter.read++;
      await this.store(candidate, screened, wanted, run);
    } else {
      run.counter.failed++;
    }

    return false;
  }

  /**
   * Count and store a board that was not read
   *
   * @param {SourceCandidateRowType} candidate
   * @param {unknown} error
   * @param {ICandidateCheckRun} run
   *
   * @returns {Promise<boolean>} True when the system refused the crawler
   */
  private async boardNotRead(candidate: SourceCandidateRowType, error: unknown, run: ICandidateCheckRun): Promise<boolean> {
    const isBlocked = error instanceof CrawlError && error.code === CrawlErrorCodeEnum.SOURCE_BLOCKED;
    const code = boardErrorCode(error);

    run.counter.failed++;
    this.logger.debug({ message: 'Candidate not read', candidate_id: candidate.source_candidate_id, reason: code });

    if (!run.dryRun) {
      await this.sourceCandidateRepository.storeFailure(candidate.source_candidate_id, code, !isBlocked);
    }

    return isBlocked;
  }

  /**
   * The fitting positions among the ones the LLM has not read yet; undefined when the LLM failed — nothing is stored
   * then, the next check asks again
   *
   * @param {SourceCandidateRowType} candidate
   * @param {IScreenedBoard} screened
   * @param {ICandidateCheckRun} run
   *
   * @throws {Error} `LLM_OUT_OF_FUNDS` if the Anthropic API refused for money
   *
   * @returns {Promise<(readonly IATSPosition[]) | undefined>}
   */
  private async wantedPositions(
    candidate: SourceCandidateRowType,
    screened: IScreenedBoard,
    run: ICandidateCheckRun
  ): Promise<readonly IATSPosition[] | undefined> {
    const isSamePreferences = candidate.source_candidate_preferences_hash === run.preferencesHash;
    const known = new Set(isSamePreferences ? candidate.source_candidate_read_hashes : []);
    const positions = screened.passing.filter(position => !known.has(positionHash(position)));

    if (positions.length === 0) {
      return [];
    }

    run.counter.asked += positions.length;

    try {
      const { company } = screened;

      return await this.atsListingService.passingRoles(sourceCandidateBoard(candidate), { company, positions }, company, run.profiles);
    } catch (error) {
      if (isOutOfFundsError(error)) {
        throw error;
      }

      this.logger.warn({
        message: 'Candidate roles not read',
        candidate_id: candidate.source_candidate_id,
        reason: (error as Error).message
      });

      return undefined;
    }
  }

  /**
   * Store the check and note a board with a fitting position, unless the owner has decided on it meanwhile
   *
   * @param {SourceCandidateRowType} candidate
   * @param {IScreenedBoard} screened
   * @param {readonly IATSPosition[]} wanted
   * @param {ICandidateCheckRun} run
   *
   * @returns {Promise<void>}
   */
  private async store(
    candidate: SourceCandidateRowType,
    screened: IScreenedBoard,
    wanted: readonly IATSPosition[],
    run: ICandidateCheckRun
  ): Promise<void> {
    const status = wanted.length > 0 ? SourceCandidateStatusEnum.PROPOSED : SourceCandidateStatusEnum.EMPTY;
    const isStored =
      run.dryRun ||
      (await this.sourceCandidateRepository.storeCheck(candidate.source_candidate_id, {
        source_candidate_company: screened.company,
        source_candidate_status: status,
        source_candidate_positions: screened.positions,
        source_candidate_matching: wanted.length,
        source_candidate_unknown: screened.unknown,
        source_candidate_examples: positionExamples(wanted),
        source_candidate_read_hashes: screened.passing.map(position => positionHash(position)),
        source_candidate_preferences_hash: run.preferencesHash
      }));

    if (!isStored || status !== SourceCandidateStatusEnum.PROPOSED) {
      return;
    }

    run.proposed.push({
      kind: candidate.source_candidate_ats_kind,
      board: candidate.source_candidate_board,
      company: screened.company,
      positions: screened.positions,
      matching: wanted.length,
      unknown: screened.unknown,
      status,
      candidateId: candidate.source_candidate_id
    });
  }
}
