import type { IListedPosition } from './listed-position.interface.js';

/**
 * A duplicate an earlier scan read, as the position of a scan, and the hash of its link then
 */
export interface IRememberedPosition {
  /**
   * Hash of the text of the link and of the surrounding text, as the LLM saw them
   *
   * @var {string}
   */
  readonly hash: string;

  /**
   * The position, with the time the LLM read it
   *
   * @var {IListedPosition}
   */
  readonly position: IListedPosition;
}
