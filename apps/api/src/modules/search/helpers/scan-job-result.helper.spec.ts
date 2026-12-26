import { describe, expect, it } from 'vitest';

import { ATSKindEnum, SourceCandidateStatusEnum } from '@job-agent/shared';

import { ListingGapEnum } from '../enums/listing-gap.enum.js';
import { SourceScanOutcomeEnum } from '../enums/source-scan-outcome.enum.js';
import { toCandidateCheckJobResult, toDiscoveryJobResult, toSourceScanJobResult } from './scan-job-result.helper.js';

/**
 * A board the discovery read, without the candidate it became
 */
const BOARD = {
  kind: ATSKindEnum.GREENHOUSE,
  board: 'contoso',
  company: 'Contoso',
  positions: 12,
  matching: 3,
  unknown: 0,
  status: SourceCandidateStatusEnum.PROPOSED
};

describe('toSourceScanJobResult', () => {
  it('names the source as the queue does and keeps every count and gap', () => {
    expect(
      toSourceScanJobResult({
        sourceId: 4,
        outcome: SourceScanOutcomeEnum.SCANNED,
        pages: 2,
        links: 40,
        positions: 9,
        reused: 5,
        ignored: 31,
        created: 4,
        skipped: 2,
        closed: 1,
        queued: 6,
        unread: 0,
        gaps: [ListingGapEnum.PAGINATION]
      })
    ).toEqual({
      source_id: 4,
      outcome: 'scanned',
      pages: 2,
      links: 40,
      positions: 9,
      reused: 5,
      ignored: 31,
      created: 4,
      skipped: 2,
      closed: 1,
      queued: 6,
      unread: 0,
      gaps: ['pagination']
    });
  });
});

describe('toCandidateCheckJobResult', () => {
  it('names the candidate of a proposed board as the queue does and keeps the counts', () => {
    const counts = { boards: 4, read: 3, asked: 2, failed: 1, skipped: 0, cards: 1 };

    expect(toCandidateCheckJobResult({ ...counts, proposed: [{ ...BOARD, candidateId: 9 }] })).toEqual({
      ...counts,
      proposed: [{ ...BOARD, candidate_id: 9 }]
    });
  });
});

describe('toDiscoveryJobResult', () => {
  it('names the candidate of a stored board as the queue does and keeps the counts', () => {
    expect(
      toDiscoveryJobResult({ queries: 3, boards: 1, known: 0, failed: 0, cards: 1, discovered: [{ ...BOARD, candidateId: 9 }] })
    ).toEqual({ queries: 3, boards: 1, known: 0, failed: 0, cards: 1, discovered: [{ ...BOARD, candidate_id: 9 }] });
  });

  it('gives a board of a dry run no candidate', () => {
    const [board] = toDiscoveryJobResult({ queries: 1, boards: 1, known: 0, failed: 0, cards: 0, discovered: [BOARD] }).discovered;

    expect(board).toEqual(BOARD);
    expect(board).not.toHaveProperty('candidate_id');
    expect(board).not.toHaveProperty('candidateId');
  });
});
