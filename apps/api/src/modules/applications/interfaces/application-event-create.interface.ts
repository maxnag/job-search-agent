import type { ApplicationEventSourceEnum, ApplicationStatusEnum } from '@job-agent/shared';

/**
 * A status written into the history of an application — by the owner, or by the code from a reply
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

  /**
   * Who writes it, `web` when not given
   *
   * @var {ApplicationEventSourceEnum | undefined}
   */
  readonly source?: ApplicationEventSourceEnum;

  /**
   * The e-mail the status was read from — one event at most per e-mail
   *
   * @var {number | undefined}
   */
  readonly jobMailMessageId?: number;

  /**
   * Take the mark *opened* off the application when the event is written — a reply the owner has not seen yet
   *
   * @var {boolean | undefined}
   */
  readonly unview?: boolean;
}
