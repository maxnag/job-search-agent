import type { ApplicationEventErrorEnum } from './application-event-error.enum';

/**
 * What the form of a new status shows after sending
 */
export interface IApplicationEventState {
  /**
   * Errors by field; `form` — the API did not store it
   *
   * @var {Partial<Record<'status' | 'at' | 'note' | 'form', ApplicationEventErrorEnum>>}
   */
  readonly errors: Partial<Record<'status' | 'at' | 'note' | 'form', ApplicationEventErrorEnum>>;

  /**
   * How many statuses were stored by this form — the form clears its note after each
   *
   * @var {number}
   */
  readonly saved: number;

  /**
   * Request id of a failure of the API — the form shows it under the error
   *
   * @var {string}
   */
  readonly requestId?: string;
}
