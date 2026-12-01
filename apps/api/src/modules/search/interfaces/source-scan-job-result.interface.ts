import type { ISourceScanSummary } from './source-scan-summary.interface.js';

/**
 * The result of a `scan-source` job as BullMQ stores it — the summary of the scan under the names of the queue
 */
export interface ISourceScanJobResult extends Omit<ISourceScanSummary, 'sourceId'> {
  /**
   * Source scanned
   *
   * @var {number}
   */
  readonly source_id: number;
}
