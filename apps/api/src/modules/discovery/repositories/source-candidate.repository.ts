import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';

import { sourceCandidates } from '@job-agent/db';
import { SourceCandidateStatusEnum } from '@job-agent/shared';

import type { IATSBoard } from '../../ats/interfaces/a-t-s-board.interface.js';
import { DatabaseService } from '../../database/services/database.service.js';
import type { CandidateCheckValuesType } from '../interfaces/candidate-check-values.interface.js';
import type { SourceCandidateInsertType } from '../interfaces/source-candidate-insert.interface.js';
import type { SourceCandidateRowType } from '../interfaces/source-candidate-row.interface.js';

/**
 * States the daily check reads again; the others are the owner's decision or wait for it
 *
 * @type {readonly SourceCandidateStatusEnum[]}
 */
const CHECKABLE_STATUSES: readonly SourceCandidateStatusEnum[] = [SourceCandidateStatusEnum.EMPTY, SourceCandidateStatusEnum.UNREAD];

/**
 * Data access of the company boards the discovery found
 */
@Injectable()
export class SourceCandidateRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Candidate by its id
   *
   * @param {number} sourceCandidateId
   *
   * @returns {Promise<SourceCandidateRowType | undefined>}
   */
  async findOne(sourceCandidateId: number): Promise<SourceCandidateRowType | undefined> {
    const [row] = await this.databaseService.db
      .select()
      .from(sourceCandidates)
      .where(eq(sourceCandidates.source_candidate_id, sourceCandidateId))
      .limit(1);

    return row;
  }

  /**
   * Store the owner's decision on a candidate, with the source it became
   *
   * @param {number} sourceCandidateId
   * @param {SourceCandidateStatusEnum} status
   * @param {number | null} sourceId
   *
   * @returns {Promise<void>}
   */
  async markDecided(sourceCandidateId: number, status: SourceCandidateStatusEnum, sourceId: number | null): Promise<void> {
    await this.databaseService.db
      .update(sourceCandidates)
      .set({ source_candidate_status: status, source_id: sourceId })
      .where(eq(sourceCandidates.source_candidate_id, sourceCandidateId));
  }

  /**
   * Proposed candidates whose card was not queued yet, the most matching positions first
   *
   * @param {number} limit
   *
   * @returns {Promise<SourceCandidateRowType[]>}
   */
  async findUnnotified(limit: number): Promise<SourceCandidateRowType[]> {
    return this.databaseService.db
      .select()
      .from(sourceCandidates)
      .where(
        and(
          eq(sourceCandidates.source_candidate_status, SourceCandidateStatusEnum.PROPOSED),
          isNull(sourceCandidates.source_candidate_notified_at)
        )
      )
      .orderBy(desc(sourceCandidates.source_candidate_matching), asc(sourceCandidates.source_candidate_id))
      .limit(limit);
  }

  /**
   * Candidates whose card was queued and that wait for the owner's decision
   *
   * @returns {Promise<number>}
   */
  async countOpenCards(): Promise<number> {
    const [row] = await this.databaseService.db
      .select({ open: count() })
      .from(sourceCandidates)
      .where(
        and(
          eq(sourceCandidates.source_candidate_status, SourceCandidateStatusEnum.PROPOSED),
          isNotNull(sourceCandidates.source_candidate_notified_at)
        )
      );

    return row?.open ?? 0;
  }

  /**
   * Note that the cards of the candidates were queued
   *
   * @param {readonly number[]} sourceCandidateIds
   *
   * @returns {Promise<void>}
   */
  async markNotified(sourceCandidateIds: readonly number[]): Promise<void> {
    if (sourceCandidateIds.length === 0) {
      return;
    }

    await this.databaseService.db
      .update(sourceCandidates)
      .set({ source_candidate_notified_at: sql`now()` })
      .where(inArray(sourceCandidates.source_candidate_id, [...sourceCandidateIds]));
  }

  /**
   * Every candidate
   *
   * @returns {Promise<SourceCandidateRowType[]>}
   */
  async findAll(): Promise<SourceCandidateRowType[]> {
    return this.databaseService.db.select().from(sourceCandidates).orderBy(asc(sourceCandidates.source_candidate_id));
  }

  /**
   * Candidates with no fitting position or not read yet, the longest unchecked first — so the ones a refusal of their
   * system left outcome first the next time
   *
   * @returns {Promise<SourceCandidateRowType[]>}
   */
  async findCheckable(): Promise<SourceCandidateRowType[]> {
    return this.databaseService.db
      .select()
      .from(sourceCandidates)
      .where(inArray(sourceCandidates.source_candidate_status, [...CHECKABLE_STATUSES]))
      .orderBy(asc(sourceCandidates.source_candidate_checked_at), asc(sourceCandidates.source_candidate_id));
  }

  /**
   * Store a board the discovery found and could not read; a board already stored stays as it is
   *
   * @param {IATSBoard} board
   * @param {string} errorCode
   *
   * @returns {Promise<void>}
   */
  async createUnread(board: IATSBoard, errorCode: string): Promise<void> {
    await this.databaseService.db
      .insert(sourceCandidates)
      .values({
        source_candidate_ats_kind: board.kind,
        source_candidate_ats_region: board.region,
        source_candidate_board: board.board,
        source_candidate_company: board.board,
        source_candidate_status: SourceCandidateStatusEnum.UNREAD,
        source_candidate_failures: 1,
        source_candidate_error: errorCode
      })
      .onConflictDoNothing();
  }

  /**
   * Store the check of a known candidate, unless the owner has decided on it meanwhile
   *
   * @param {number} sourceCandidateId
   * @param {CandidateCheckValuesType} values
   *
   * @returns {Promise<boolean>} False when the candidate is decided and nothing was written
   */
  async storeCheck(sourceCandidateId: number, values: CandidateCheckValuesType): Promise<boolean> {
    const rows = await this.databaseService.db
      .update(sourceCandidates)
      .set({
        ...values,
        source_candidate_failures: 0,
        source_candidate_error: null,
        source_candidate_checked_at: sql`now()`
      })
      .where(
        and(
          eq(sourceCandidates.source_candidate_id, sourceCandidateId),
          inArray(sourceCandidates.source_candidate_status, [...CHECKABLE_STATUSES])
        )
      )
      .returning({ sourceCandidateId: sourceCandidates.source_candidate_id });

    return rows.length > 0;
  }

  /**
   * Note that a known candidate was not read; its status and counts stay
   *
   * @param {number} sourceCandidateId
   * @param {string} errorCode
   * @param {boolean} isBoardFailure False when the whole system refused — not counted against the board
   *
   * @returns {Promise<void>}
   */
  async storeFailure(sourceCandidateId: number, errorCode: string, isBoardFailure: boolean): Promise<void> {
    await this.databaseService.db
      .update(sourceCandidates)
      .set({
        source_candidate_failures: sql`${sourceCandidates.source_candidate_failures} + ${isBoardFailure ? 1 : 0}`,
        source_candidate_error: errorCode,
        source_candidate_checked_at: sql`now()`
      })
      .where(eq(sourceCandidates.source_candidate_id, sourceCandidateId));
  }

  /**
   * Store a checked board: a new candidate, or the next check of a known one — its counts, status and check time
   *
   * @param {SourceCandidateInsertType} values
   *
   * @throws {Error} `SOURCE_CANDIDATE_NOT_STORED` if the database returns no row
   *
   * @returns {Promise<SourceCandidateRowType>}
   */
  async upsert(values: SourceCandidateInsertType): Promise<SourceCandidateRowType> {
    const [row] = await this.databaseService.db
      .insert(sourceCandidates)
      .values(values)
      .onConflictDoUpdate({
        target: [
          sourceCandidates.source_candidate_ats_kind,
          sourceCandidates.source_candidate_ats_region,
          sourceCandidates.source_candidate_board
        ],
        set: {
          source_candidate_company: values.source_candidate_company,
          source_candidate_status: values.source_candidate_status,
          source_candidate_positions: values.source_candidate_positions,
          source_candidate_matching: values.source_candidate_matching,
          source_candidate_unknown: values.source_candidate_unknown ?? 0,
          source_candidate_examples: values.source_candidate_examples ?? [],
          source_candidate_read_hashes: values.source_candidate_read_hashes ?? [],
          source_candidate_preferences_hash: values.source_candidate_preferences_hash ?? null,
          source_candidate_failures: 0,
          source_candidate_error: null,
          source_candidate_checked_at: sql`now()`
        }
      })
      .returning();

    if (!row) {
      throw new Error(
        `SOURCE_CANDIDATE_NOT_STORED: ${values.source_candidate_ats_kind} ${values.source_candidate_ats_region} ${values.source_candidate_board}`
      );
    }

    return row;
  }
}
