import type { IATSBoard } from './a-t-s-board.interface.js';

/**
 * A position on a company board of an applicant tracking system
 */
export interface IATSPosting extends IATSBoard {
  /**
   * Id of the position on the board: a job id on Greenhouse, a posting id on Lever, a position uid on Comeet
   *
   * @var {string}
   */
  readonly externalId: string;
}
