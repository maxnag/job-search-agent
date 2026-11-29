import type { ApplicationChannelEnum } from '@job-agent/shared';

/**
 * What a choice may carry besides its kind
 */
export interface IVacancyActionOptions {
  /**
   * The Telegram message the button was pressed under
   *
   * @var {number}
   */
  readonly messageId?: number;

  /**
   * How the application was sent — only with `applied`
   *
   * @var {ApplicationChannelEnum}
   */
  readonly channel?: ApplicationChannelEnum;

  /**
   * Profile whose resume went with the application — only with `applied`
   *
   * @var {number}
   */
  readonly profileId?: number;
}
