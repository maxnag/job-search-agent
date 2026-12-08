import type { IJobTraceData } from '../../logging/interfaces/job-trace-data.interface.js';

/**
 * Data of a `vacancy-matched` job: a new `fit` or `almost` verdict whose card is to be sent
 */
export interface IVacancyMatchJob extends IJobTraceData {
  /**
   * The verdict row
   *
   * @var {number}
   */
  readonly vacancy_match_id: number;
}
