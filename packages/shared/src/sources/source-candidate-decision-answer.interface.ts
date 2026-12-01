import type { SourceCandidateStatusEnum } from './source-candidate-status.enum.js';

/**
 * What a decision about a candidate did
 */
export interface ISourceCandidateDecisionAnswer {
  /**
   * Status of the candidate after the decision — `added` stays `added` whatever was asked
   *
   * @var {SourceCandidateStatusEnum}
   */
  readonly status: SourceCandidateStatusEnum;

  /**
   * The source the board became; null unless added
   *
   * @var {number | null}
   */
  readonly source_id: number | null;
}
