import type { SourceAddAnswerType } from '@/server/schemas/source-add-answer.schema';

import type { SourceAddErrorEnum } from './source-add-error.enum';

/**
 * What the form *Add a source* shows after a send: the answer, or why it failed
 */
export interface ISourceAddState {
  /**
   * The answer of the API
   *
   * @var {SourceAddAnswerType | null}
   */
  readonly answer: SourceAddAnswerType | null;

  /**
   * Why it failed
   *
   * @var {SourceAddErrorEnum | null}
   */
  readonly error: SourceAddErrorEnum | null;

  /**
   * Request id of a failure of the API — the form shows it under the error
   *
   * @var {string}
   */
  readonly requestId?: string;
}
