import type { IDiscoveredBoard } from './discovery-summary.interface.js';

/**
 * What one check of the known candidates did
 */
export interface ICandidateCheckSummary {
  /**
   * Candidates to check
   *
   * @var {number}
   */
  readonly boards: number;

  /**
   * Candidates read
   *
   * @var {number}
   */
  readonly read: number;

  /**
   * Positions the LLM was asked about — the ones it had not read before
   *
   * @var {number}
   */
  readonly asked: number;

  /**
   * Candidates that could not be read or judged, tried again by the next check
   *
   * @var {number}
   */
  readonly failed: number;

  /**
   * Candidates left for the next check because their system refused the crawler
   *
   * @var {number}
   */
  readonly skipped: number;

  /**
   * Candidate cards queued for the owner
   *
   * @var {number}
   */
  readonly cards: number;

  /**
   * Boards with a fitting position now
   *
   * @var {readonly IDiscoveredBoard[]}
   */
  readonly proposed: readonly IDiscoveredBoard[];
}
