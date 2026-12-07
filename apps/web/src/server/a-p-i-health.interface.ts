import type { APIHealthStatusEnum } from './a-p-i-health-status.enum';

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
}
