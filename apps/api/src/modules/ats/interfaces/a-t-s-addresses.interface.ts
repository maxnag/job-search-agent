import type { ATSKindEnum, ATSRegionEnum } from '@job-agent/shared';

import type { IATSBoard } from './a-t-s-board.interface.js';

/**
 * Where one applicant tracking system is on the web: the links of its boards, positions and application forms, read
 * and built by code, and the site a web search finds its boards on. One per system, next to its client
 */
export interface IATSAddresses {
  /**
   * The system
   *
   * @var {ATSKindEnum}
   */
  readonly kind: ATSKindEnum;

  /**
   * Hosts of its boards and job pages, with the region whose boards each serves — a host that mirrors the boards of
   * the main region stands for `MAIN`
   *
   * @var {ReadonlyMap<string, ATSRegionEnum>}
   */
  readonly hosts: ReadonlyMap<string, ATSRegionEnum>;

  /**
   * The site a web search is narrowed to (`site:`) to find its boards; absent for a system the discovery does not search
   *
   * @var {string | undefined}
   */
  readonly searchSite?: string;

  /**
   * The board a link on one of its hosts leads to: the system and the name, the region comes from the host
   *
   * @param {URL} url
   * @param {readonly string[]} segments The non-empty segments of its path
   *
   * @returns {Omit<IATSBoard, 'region'> | undefined}
   */
  parseBoard(url: URL, segments: readonly string[]): Omit<IATSBoard, 'region'> | undefined;

  /**
   * The id of the position a link leads to, as written in it
   *
   * @param {URL} url
   * @param {readonly string[]} segments The non-empty segments of its path
   *
   * @returns {string | undefined}
   */
  postingId(url: URL, segments: readonly string[]): string | undefined;

  /**
   * Link to a board, on a host of its region
   *
   * @param {IATSBoard} board
   *
   * @returns {string}
   */
  boardURL(board: IATSBoard): string;

  /**
   * The part of a board that tells it apart from the other boards of the system
   *
   * @param {string} board
   *
   * @returns {string}
   */
  boardName(board: string): string;

  /**
   * Link to the application form of a position, on a host of the region of its board; absent for a system whose form no
   * filler knows
   *
   * @param {IATSBoard} board
   * @param {string} externalId
   *
   * @returns {string}
   */
  applyFormURL?(board: IATSBoard, externalId: string): string;
}
