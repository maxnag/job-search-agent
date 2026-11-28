import type { ATSKindEnum } from './a-t-s-kind.enum.js';
import type { SourceCandidateStatusEnum } from './source-candidate-status.enum.js';

/**
 * The source a candidate became
 */
export interface ISourceCandidateSource {
  /**
   * Source id
   *
   * @var {number}
   */
  readonly sourceId: number;

  /**
   * Name
   *
   * @var {string}
   */
  readonly name: string;
}

/**
 * A company board the discovery found, as the web UI shows it
 */
export interface ISourceCandidateItem {
  /**
   * Candidate id
   *
   * @var {number}
   */
  readonly sourceCandidateId: number;

  /**
   * Applicant tracking system
   *
   * @var {ATSKindEnum}
   */
  readonly atsKind: ATSKindEnum;

  /**
   * The board within it
   *
   * @var {string}
   */
  readonly board: string;

  /**
   * Link of the board
   *
   * @var {string}
   */
  readonly boardURL: string;

  /**
   * Company, as the board names it
   *
   * @var {string}
   */
  readonly company: string;

  /**
   * State
   *
   * @var {SourceCandidateStatusEnum}
   */
  readonly status: SourceCandidateStatusEnum;

  /**
   * Positions on the board
   *
   * @var {number}
   */
  readonly positions: number;

  /**
   * Positions the profiles want
   *
   * @var {number}
   */
  readonly matching: number;

  /**
   * Positions whose place is not known well enough to judge
   *
   * @var {number}
   */
  readonly unknown: number;

  /**
   * A few matching position titles, as text from the web
   *
   * @var {readonly string[]}
   */
  readonly examples: readonly string[];

  /**
   * Last checked, ISO 8601
   *
   * @var {string}
   */
  readonly checkedAt: string;

  /**
   * When its card was queued, ISO 8601
   *
   * @var {string | null}
   */
  readonly notifiedAt: string | null;

  /**
   * The source it became, once added
   *
   * @var {ISourceCandidateSource | null}
   */
  readonly source: ISourceCandidateSource | null;
}
