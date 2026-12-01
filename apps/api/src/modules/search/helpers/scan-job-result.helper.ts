import type { IDiscoveryJobResult } from '../../discovery/interfaces/discovery-job-result.interface.js';
import type { IDiscoverySummary } from '../../discovery/interfaces/discovery-summary.interface.js';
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
  return {
    ...summary,
    discovered: summary.discovered.map(({ candidateId, ...board }) =>
      candidateId === undefined ? board : { ...board, candidate_id: candidateId }
    )
  };
}
