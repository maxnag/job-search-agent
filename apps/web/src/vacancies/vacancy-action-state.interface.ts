import type { VacancyActionKindEnum } from '@job-agent/shared';

/**
 * What the buttons of a vacancy show after a press
 */
export interface IVacancyActionState {
  /**
   * The latest choice about the vacancy, as the API stored it
   *
   * @var {VacancyActionKindEnum | null}
   */
  readonly kind: VacancyActionKindEnum | null;

  /**
   * True when the last press was not saved
   *
   * @var {boolean}
   */
  readonly failed: boolean;

  /**
   * Request id of a press the API failed — shown under the error
   *
   * @var {string}
   */
  readonly requestId?: string;
}
