import type { ApplicationStatusEnum } from '@job-agent/shared';

/**
 * A status the owner sets on an application
 */
export interface IApplicationEventCreate {
  /**
   * Application id
   *
   * @var {number}
   */
  readonly applicationId: number;

  /**
   * Status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;

  /**
   * Day of the event, `YYYY-MM-DD`
   *
   * @var {string}
   */
  readonly at: string;

  /**
   * Note
   *
   * @var {string | null}
   */
  readonly note: string | null;
}
