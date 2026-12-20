import type { APIHealthStatusEnum } from './a-p-i-health-status.enum';
import type { IAPIOutOfFunds } from './a-p-i-out-of-funds.interface';
import type { HealthPartType } from './health-part.type';

/**
 * Health of the API as the header shows it; the version and the uptime are known only when the API answered
 */
export interface IAPIHealth {
  /**
   * State of the API
   *
   * @var {APIHealthStatusEnum}
   */
  readonly status: APIHealthStatusEnum;

  /**
   * Version of the API
   *
   * @var {string | undefined}
   */
  readonly version?: string;

  /**
   * Whole seconds the API runs since its start
   *
   * @var {number | undefined}
   */
  readonly uptimeSeconds?: number;

  /**
   * Paid APIs of the agent out of funds; empty when the API did not answer
   *
   * @var {readonly IAPIOutOfFunds[]}
   */
  readonly outOfFunds: readonly IAPIOutOfFunds[];

  /**
   * Our own services that are down; empty when the API did not answer
   *
   * @var {readonly HealthPartType[]}
   */
  readonly downParts: readonly HealthPartType[];
}
