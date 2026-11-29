import type { ApplicationChannelEnum } from './application-channel.enum.js';
import type { ApplicationStatusEnum } from './application-status.enum.js';

/**
 * A new status of an application sent to the API
 */
export interface IApplicationEventRequest {
  /**
   * Status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;

  /**
   * Date of the event, `YYYY-MM-DD`, not in the future
   *
   * @var {string}
   */
  readonly at: string;

  /**
   * Note
   *
   * @var {string}
   */
  readonly note?: string;
}

/**
 * The channel of an application sent to the API
 */
export interface IApplicationChannelRequest {
  /**
   * Channel
   *
   * @var {ApplicationChannelEnum}
   */
  readonly channel: ApplicationChannelEnum;
}
