import type { ApplicationChannelEnum } from '@job-agent/shared';

/**
 * The details a choice `applied` may carry: how the application was sent and which profile went with it
 */
export interface IApplicationOpenOptions {
  /**
   * How it was sent
   *
   * @var {ApplicationChannelEnum}
   */
  readonly channel?: ApplicationChannelEnum;

  /**
   * Profile whose current resume went with it; without one — the best fitting profile
   *
   * @var {number}
   */
  readonly profileId?: number;
}

/**
 * An application to open, as the repository stores it
 */
export interface IApplicationCreate {
  /**
   * Vacancy id
   *
   * @var {number}
   */
  readonly vacancyId: number;

  /**
   * Resume version that went with it
   *
   * @var {number | null}
   */
  readonly resumeId: number | null;

  /**
   * How it was sent
   *
   * @var {ApplicationChannelEnum | null}
   */
  readonly channel: ApplicationChannelEnum | null;

  /**
   * Today on the owner's machine, `YYYY-MM-DD` — the day of its first status
   *
   * @var {string}
   */
  readonly today: string;
}

/**
 * What opening an application did
 */
export interface IApplicationOpened {
  /**
   * Application id
   *
   * @var {number}
   */
  readonly applicationId: number;

  /**
   * false when the vacancy already had one, left as it was
   *
   * @var {boolean}
   */
  readonly created: boolean;
}
