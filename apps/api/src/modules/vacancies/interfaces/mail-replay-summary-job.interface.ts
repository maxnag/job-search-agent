import type { IJobTraceData } from '../../logging/interfaces/job-trace-data.interface.js';

/**
 * Data of a `mail-replay-summary` job: the mailbox was read again, the owner gets one message instead of one per reply
 */
export interface IMailReplaySummaryJob extends IJobTraceData {
  /**
   * Replies read
   *
   * @var {number}
   */
  readonly replies: number;

  /**
   * Statuses written into applications
   *
   * @var {number}
   */
  readonly events: number;

  /**
   * Replies no application was found for
   *
   * @var {number}
   */
  readonly unmatched: number;
}
