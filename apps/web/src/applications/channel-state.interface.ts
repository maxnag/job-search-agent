/**
 * What the channel of an application shows after a change
 */
export interface IChannelState {
  /**
   * True when the last change was not saved
   *
   * @var {boolean}
   */
  readonly failed: boolean;

  /**
   * Request id of a change the API failed — shown under the error
   *
   * @var {string}
   */
  readonly requestId?: string;
}
