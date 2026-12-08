import type { IJobTraceData } from '../../logging/interfaces/job-trace-data.interface.js';
import type { IVacancyJob } from './vacancy-job.interface.js';

/**
 * Data of the job `extract-vacancy`
 */
export interface IExtractVacancyJob extends IVacancyJob, IJobTraceData {
  /**
   * The source that listed the vacancy; absent — the vacancy's own
   *
   * @var {number | undefined}
   */
  readonly source_id?: number;

  /**
   * Extract although the source is switched off
   *
   * @var {boolean | undefined}
   */
  readonly force?: boolean;
}
