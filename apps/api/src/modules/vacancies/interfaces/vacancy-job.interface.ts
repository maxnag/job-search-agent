import type { IJobTraceData } from '../../logging/interfaces/job-trace-data.interface.js';

/**
 * Data of a job about one vacancy: `vacancy-closed`, `vacancy-action-sync`
 */
export interface IVacancyJob extends IJobTraceData {
  /**
   * The vacancy
   *
   * @var {number}
   */
  readonly vacancy_id: number;
}
