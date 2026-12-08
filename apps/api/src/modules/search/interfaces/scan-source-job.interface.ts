import type { IJobTraceData } from '../../logging/interfaces/job-trace-data.interface.js';

/**
 * Data of a `scan-source` job
 */
export interface IScanSourceJob extends IJobTraceData {
  /**
   * Source to scan
   *
   * @var {number}
   */
  readonly source_id: number;

  /**
   * Scan a source switched off or stopped by the crawler — the owner asked for it by hand
   *
   * @var {boolean}
   */
  readonly force?: boolean;
}
