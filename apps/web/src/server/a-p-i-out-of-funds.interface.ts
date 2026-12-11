import type { OutOfFundsProviderEnum, OutOfFundsReasonEnum } from '@job-agent/shared';

/**
 * A paid API of the agent that ran out of funds, as the header shows it
 */
export interface IAPIOutOfFunds {
  /**
   * The paid API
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
   * When it refused first
   *
   * @var {Date}
   */
  readonly since: Date;
}
