import type { IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';

/**
 * A board read and screened by code, before the LLM reads any title
 */
export interface IScreenedBoard {
  /**
   * Company name — from the board, else the board name
   *
   * @var {string}
   */
  readonly company: string;

  /**
   * Published positions
   *
   * @var {number}
   */
  readonly positions: number;

  /**
   * Positions whose country, or work mode where it matters, is not known
   *
   * @var {number}
   */
  readonly unknown: number;

  /**
   * Positions some profile wants by company and place
   *
   * @var {readonly IATSPosition[]}
   */
  readonly passing: readonly IATSPosition[];
}
