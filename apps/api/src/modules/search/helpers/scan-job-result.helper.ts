import type { ICandidateCheckJobResult } from '../../discovery/interfaces/candidate-check-job-result.interface.js';
import type { ICandidateCheckSummary } from '../../discovery/interfaces/candidate-check-summary.interface.js';
import type { IDiscoveredBoardJobResult, IDiscoveryJobResult } from '../../discovery/interfaces/discovery-job-result.interface.js';
import type { IDiscoveredBoard, IDiscoverySummary } from '../../discovery/interfaces/discovery-summary.interface.js';
import type { ISourceScanJobResult } from '../interfaces/source-scan-job-result.interface.js';
import type { ISourceScanSummary } from '../interfaces/source-scan-summary.interface.js';

/**
 * The summary of a scan as the result of its `scan-source` job
 *
 * @param {ISourceScanSummary} summary
 *
 * @returns {ISourceScanJobResult}
 */
export function toSourceScanJobResult(summary: ISourceScanSummary): ISourceScanJobResult {
  const { sourceId, ...rest } = summary;

  return { source_id: sourceId, ...rest };
}

/**
 * The summary of a discovery run as the result of its `discover-sources` job
 *
 * @param {IDiscoverySummary} summary
 *
 * @returns {IDiscoveryJobResult}
 */
export function toDiscoveryJobResult(summary: IDiscoverySummary): IDiscoveryJobResult {
  return { ...summary, discovered: summary.discovered.map(board => toBoardJobResult(board)) };
}

/**
 * The summary of a check of the known candidates as the result of its `check-candidates` job
 *
 * @param {ICandidateCheckSummary} summary
 *
 * @returns {ICandidateCheckJobResult}
 */
export function toCandidateCheckJobResult(summary: ICandidateCheckSummary): ICandidateCheckJobResult {
  return { ...summary, proposed: summary.proposed.map(board => toBoardJobResult(board)) };
}

/**
 * A board under the names of the queue
 *
 * @param {IDiscoveredBoard} discovered
 *
 * @returns {IDiscoveredBoardJobResult}
 */
function toBoardJobResult(discovered: IDiscoveredBoard): IDiscoveredBoardJobResult {
  const { candidateId, ...board } = discovered;

  return candidateId === undefined ? board : { ...board, candidate_id: candidateId };
}
