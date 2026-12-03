import type { ViewedKindEnum } from './viewed-kind.enum.js';

/**
 * A record the owner opened, sent to the API
 */
export interface IViewedRequest {
  /**
   * Kind of the record
   *
   * @var {ViewedKindEnum}
   */
  readonly kind: ViewedKindEnum;

  /**
   * Id of the record as text; for a company — its key
   *
   * @var {string}
   */
  readonly key: string;
}
