import type { IDiscoveredBoard, IDiscoverySummary } from './discovery-summary.interface.js';

/**
 * A board of the result of a `discover-sources` job, under the names of the queue
 */
export interface IDiscoveredBoardJobResult extends Omit<IDiscoveredBoard, 'candidateId'> {
  /**
   * Id of the stored candidate; absent on a dry run
   *
   * @var {number | undefined}
   */
  readonly candidate_id?: number;
}

/**
 * The result of a `discover-sources` job as BullMQ stores it — the summary of the run under the names of the queue
 */
export interface IDiscoveryJobResult extends Omit<IDiscoverySummary, 'discovered'> {
  /**
   * The boards read
   *
   * @var {readonly IDiscoveredBoardJobResult[]}
   */
  readonly discovered: readonly IDiscoveredBoardJobResult[];
}
