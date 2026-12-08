import type { ApplyFormAnswerType } from '@/server/schemas/apply-form-answer.schema';

import type { ApplyFormErrorEnum } from './apply-form-error.enum';

/**
 * What the panel shows after the form was asked to be filled in: what was filled, or why it failed
 */
export interface IApplyFormState {
  /**
   * The answer of the API
   *
   * @var {ApplyFormAnswerType | null}
   */
  readonly answer: ApplyFormAnswerType | null;

  /**
   * Why it failed
   *
   * @var {ApplyFormErrorEnum | null}
   */
  readonly error: ApplyFormErrorEnum | null;

  /**
   * Request id of a failure of the API — the form shows it under the error
   *
   * @var {string}
   */
  readonly requestId?: string;
}
