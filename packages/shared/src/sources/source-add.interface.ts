import type { ATSKindEnum } from './a-t-s-kind.enum.js';
import type { SourceFetchModeEnum } from './source-fetch-mode.enum.js';

/**
 * The source an addition made or found
 */
export interface ISourceAddSource {
  /**
   * Source id
   *
   * @var {number}
   */
  readonly source_id: number;

  /**
   * Name
   *
   * @var {string}
   */
  readonly name: string;

  /**
   * Listing page or board
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * How its listing is loaded
   *
   * @var {SourceFetchModeEnum}
   */
  readonly fetch_mode: SourceFetchModeEnum;
}

/**
 * The board a link to an applicant tracking system led to
 */
export interface ISourceAddBoard {
  /**
   * Applicant tracking system
   *
   * @var {ATSKindEnum}
   */
  readonly kind: ATSKindEnum;

  /**
   * The board within it
   *
   * @var {string}
   */
  readonly board: string;
}

/**
 * A source that looks like the same company as the one added
 */
export interface ISourceAddSimilar {
  /**
   * Source id
   *
   * @var {number}
   */
  readonly source_id: number;

  /**
   * Name
   *
   * @var {string}
   */
  readonly name: string;

  /**
   * Listing page or board
   *
   * @var {string}
   */
  readonly url: string;
}

/**
 * What adding a source by its link did
 */
export interface ISourceAddAnswer {
  /**
   * A new source; false when the link already was one
   *
   * @var {boolean}
   */
  readonly created: boolean;

  /**
   * Its first scan is queued
   *
   * @var {boolean}
   */
  readonly scan_queued: boolean;

  /**
   * The source
   *
   * @var {ISourceAddSource}
   */
  readonly source: ISourceAddSource;

  /**
   * The board, when the link led to one
   *
   * @var {ISourceAddBoard | null}
   */
  readonly board: ISourceAddBoard | null;

  /**
   * Positions on a new board
   *
   * @var {number | null}
   */
  readonly positions: number | null;

  /**
   * Entries of a new RSS or Atom feed
   *
   * @var {number | null}
   */
  readonly entries: number | null;

  /**
   * Positions of a new board that pass the company and place screening
   *
   * @var {number | null}
   */
  readonly passing: number | null;

  /**
   * Positions of a new board with a known country
   *
   * @var {number | null}
   */
  readonly located: number | null;

  /**
   * Other sources that look like the same company as a new one
   *
   * @var {readonly ISourceAddSimilar[]}
   */
  readonly similar: readonly ISourceAddSimilar[];

  /**
   * The address of a new page looks like one vacancy, not a list — a guess
   *
   * @var {boolean}
   */
  readonly looks_like_posting: boolean;
}
