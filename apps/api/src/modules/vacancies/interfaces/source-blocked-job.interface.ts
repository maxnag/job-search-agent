import type { IJobTraceData } from '../../logging/interfaces/job-trace-data.interface.js';

/**
 * Data of a `source-blocked` job: the crawler stopped a source, the owner is told
 */
export interface ISourceBlockedJob extends IJobTraceData {
  /**
   * Source stopped — its `source_status` and `source_last_error` say why
   *
   * @var {number}
   */
  readonly source_id: number;
}
