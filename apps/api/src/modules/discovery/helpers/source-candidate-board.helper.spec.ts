import { describe, expect, it } from 'vitest';

import { ATSKindEnum, ATSRegionEnum, SourceCandidateStatusEnum } from '@job-agent/shared';

import type { SourceCandidateRowType } from '../interfaces/source-candidate-row.interface.js';
import { sourceCandidateBoard } from './source-candidate-board.helper.js';

describe('sourceCandidateBoard', () => {
  it('gives the system, the region and the name of the board of a candidate', () => {
    const candidate = {
      source_candidate_id: 1,
      source_candidate_ats_kind: ATSKindEnum.LEVER,
      source_candidate_ats_region: ATSRegionEnum.EU,
      source_candidate_board: 'Contoso',
      source_candidate_status: SourceCandidateStatusEnum.PROPOSED
    } as SourceCandidateRowType;

    expect(sourceCandidateBoard(candidate)).toEqual({ kind: 'lever', board: 'Contoso', region: 'eu' });
  });
});
