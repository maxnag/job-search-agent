import type { OutOfFundsProviderEnum } from './out-of-funds-provider.enum.js';
import type { OutOfFundsReasonEnum } from './out-of-funds-reason.enum.js';

/**
 * A paid API out of funds, as `/health` gives it
 */
export interface IOutOfFundsEntry {
  /**
   * The API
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
   * When it refused first, ISO 8601
   *
   * @var {string}
   */
  readonly since: string;
}
