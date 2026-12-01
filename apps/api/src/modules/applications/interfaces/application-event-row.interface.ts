import type { ApplicationStatusEnum } from '@job-agent/shared';

/**
 * A status in the history of an application, as stored
 */
export interface IApplicationEventRow {
  /**
   * Event id
   *
   * @var {number}
   */
  readonly applicationEventId: number;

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
