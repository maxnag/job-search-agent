import type { IATSBoard } from '../../ats/interfaces/a-t-s-board.interface.js';
import type { SourceCandidateRowType } from '../interfaces/source-candidate-row.interface.js';

/**
 * The board a candidate stands for: its system, region and name
 *
 * @param {SourceCandidateRowType} candidate
 *
 * @returns {IATSBoard}
 */
export function sourceCandidateBoard(candidate: SourceCandidateRowType): IATSBoard {
  return {
    kind: candidate.source_candidate_ats_kind,
    board: candidate.source_candidate_board,
    region: candidate.source_candidate_ats_region
  };
}
