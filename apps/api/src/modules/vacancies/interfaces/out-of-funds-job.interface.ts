import type { OutOfFundsProviderEnum, OutOfFundsReasonEnum } from '@job-agent/shared';

import type { IJobTraceData } from '../../logging/interfaces/job-trace-data.interface.js';

/**
 * Data of an `out-of-funds` job: a paid API refused a request for money, the owner is told
 */
export interface IOutOfFundsJob extends IJobTraceData {
  /**
   * The API out of funds
   *
   * @var {OutOfFundsProviderEnum}
   */
  readonly provider: OutOfFundsProviderEnum;

  /**
   * Why it refused
   *
   * @var {OutOfFundsReasonEnum}
   */
  readonly reason: OutOfFundsReasonEnum;

  /**
   * When it refused, ISO 8601
   *
   * @var {string}
   */
  readonly since: string;
}
