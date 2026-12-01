import type { ApplicationChannelEnum, VacancyActionKindEnum } from '@job-agent/shared';

/**
 * The owner's choice about a vacancy; `applied` may carry the channel and the profile of the application
 */
export interface IVacancyAction {
  /**
   * Choice
   *
   * @var {VacancyActionKindEnum}
   */
  readonly kind: VacancyActionKindEnum;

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
