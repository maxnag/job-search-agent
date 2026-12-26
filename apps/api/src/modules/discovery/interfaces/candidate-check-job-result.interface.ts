import type { ICandidateCheckSummary } from './candidate-check-summary.interface.js';
import type { IDiscoveredBoardJobResult } from './discovery-job-result.interface.js';

/**
 * The result of a `check-candidates` job as BullMQ stores it — the summary of the check under the names of the queue
 */
export interface ICandidateCheckJobResult extends Omit<ICandidateCheckSummary, 'proposed'> {
  /**
   * Boards with a fitting position now
   *
   * @var {readonly IDiscoveredBoardJobResult[]}
   */
  readonly proposed: readonly IDiscoveredBoardJobResult[];
}
