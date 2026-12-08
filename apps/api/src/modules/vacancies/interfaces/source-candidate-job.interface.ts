import type { IJobTraceData } from '../../logging/interfaces/job-trace-data.interface.js';

/**
 * A `notify` job: a company board the discovery proposes to the owner
 */
export interface ISourceCandidateJob extends IJobTraceData {
  /**
   * Id of the candidate
   *
   * @var {number}
   */
  readonly source_candidate_id: number;
}
