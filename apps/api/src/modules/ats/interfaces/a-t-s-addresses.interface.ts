import type { ATSKindEnum } from '@job-agent/shared';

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
   * Hosts of its boards and job pages
   *
   * @var {ReadonlySet<string>}
   */
  readonly hosts: ReadonlySet<string>;

  /**
   * Hosts of another region that serve the same boards, with the host each stands for
   *
   * @var {ReadonlyMap<string, string>}
   */
  readonly regionHosts: ReadonlyMap<string, string>;

  /**
   * The site a web search is narrowed to (`site:`) to find its boards
   *
   * @var {string}
   */
  readonly searchSite: string;

  /**
   * The board a link on one of its hosts leads to
   *
   * @param {URL} url
   * @param {readonly string[]} segments The non-empty segments of its path
   *
   * @returns {IATSBoard | undefined}
   */
  parseBoard(url: URL, segments: readonly string[]): IATSBoard | undefined;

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
   * Link to a board
   *
   * @param {string} board
   *
   * @returns {string}
   */
  boardURL(board: string): string;

  /**
   * The part of a board that tells it apart from the other boards of the system
   *
   * @param {string} board
   *
   * @returns {string}
   */
  boardName(board: string): string;

  /**
   * Link to the application form of a position
   *
   * @param {string} board
   * @param {string} externalId
   *
   * @returns {string}
   */
  applyFormURL(board: string, externalId: string): string;
}
