import type { ApplicationChannelEnum } from '../applications/application-channel.enum.js';
import type { VacancyActionKindEnum } from './vacancy-action-kind.enum.js';

/**
 * A choice of the owner sent to the API
 */
export interface IVacancyActionRequest {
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
  readonly profile_id?: number;
}

/**
 * What the API did with a choice
 */
export interface IVacancyActionAnswer {
  /**
   * Choice
   *
   * @var {VacancyActionKindEnum}
   */
  readonly kind: VacancyActionKindEnum;

  /**
   * false when the latest choice was already this one — nothing new is stored
   *
   * @var {boolean}
   */
  readonly recorded: boolean;

  /**
   * The application of the vacancy, once `applied` was chosen
   *
   * @var {number | null}
   */
  readonly application_id: number | null;
}
