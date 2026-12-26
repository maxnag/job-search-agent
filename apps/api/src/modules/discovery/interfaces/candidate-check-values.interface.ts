import type { SourceCandidateInsertType } from './source-candidate-insert.interface.js';

/**
 * What a check of a known candidate stores: the counts, the status and what the LLM has read
 */
export type CandidateCheckValuesType = Required<
  Pick<
    SourceCandidateInsertType,
    | 'source_candidate_company'
    | 'source_candidate_status'
    | 'source_candidate_positions'
    | 'source_candidate_matching'
    | 'source_candidate_unknown'
    | 'source_candidate_examples'
    | 'source_candidate_read_hashes'
    | 'source_candidate_preferences_hash'
  >
>;
