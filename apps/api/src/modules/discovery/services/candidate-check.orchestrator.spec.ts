import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ATSKindEnum, ATSRegionEnum, OutOfFundsProviderEnum, OutOfFundsReasonEnum, SourceCandidateStatusEnum } from '@job-agent/shared';

import type { IATSBoard } from '../../ats/interfaces/a-t-s-board.interface.js';
import type { IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';
import { outOfFundsError } from '../../billing/helpers/out-of-funds-error.helper.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import type { IProfilePreferencesEntry } from '../../search/interfaces/profile-preferences-entry.interface.js';
import type { SourceRowType } from '../../search/interfaces/source-row.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import { ATSListingService } from '../../search/services/a-t-s-listing.service.js';
import { ProfilePreferencesService } from '../../search/services/profile-preferences.service.js';
import { DiscoveryStageEnum } from '../enums/discovery-stage.enum.js';
import { positionHash, preferencesHash } from '../helpers/position-hash.helper.js';
import type { IScreenedBoard } from '../interfaces/screened-board.interface.js';
import type { SourceCandidateRowType } from '../interfaces/source-candidate-row.interface.js';
import { SourceCandidateRepository } from '../repositories/source-candidate.repository.js';
import { BoardScreeningService } from './board-screening.service.js';
import { CandidateCardService } from './candidate-card.service.js';
import { CandidateCheckOrchestrator } from './candidate-check.orchestrator.js';

const PROFILES: IProfilePreferencesEntry[] = [
  { name: 'developer', preferences: { role_families: [], places: [], excluded_companies: [] } }
];

const READ = position('Backend Engineer');

const FRESH = position('Backend Lead');

/**
 * A position that passed the screening by code
 *
 * @param {string} title
 *
 * @returns {IATSPosition}
 */
function position(title: string): IATSPosition {
  return {
    externalId: title,
    url: `https://example.com/${title}`,
    title,
    country: 'IL',
    city: null,
    workMode: null,
    location: 'Haifa',
    department: null
  };
}

/**
 * A screened board
 *
 * @param {readonly IATSPosition[]} passing
 *
 * @returns {IScreenedBoard}
 */
function screened(passing: readonly IATSPosition[]): IScreenedBoard {
  return { company: 'Northwind', positions: 12, unknown: 3, passing };
}

/**
 * A candidate to check, whose only passing position the LLM has read
 *
 * @param {number} id
 * @param {Partial<SourceCandidateRowType>} [changes]
 *
 * @returns {SourceCandidateRowType}
 */
function candidate(id: number, changes: Partial<SourceCandidateRowType> = {}): SourceCandidateRowType {
  return {
    source_candidate_id: id,
    source_candidate_ats_kind: ATSKindEnum.GREENHOUSE,
    source_candidate_ats_region: ATSRegionEnum.MAIN,
    source_candidate_board: `board${id}`,
    source_candidate_status: SourceCandidateStatusEnum.EMPTY,
    source_candidate_read_hashes: [positionHash(READ)],
    source_candidate_preferences_hash: preferencesHash(PROFILES),
    ...changes
  } as SourceCandidateRowType;
}

describe('CandidateCheckOrchestrator (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: CandidateCheckOrchestrator;
  let screening: DeepMocked<BoardScreeningService>;
  let listings: DeepMocked<ATSListingService>;
  let candidates: DeepMocked<SourceCandidateRepository>;
  let sources: DeepMocked<SourceRepository>;
  let cards: DeepMocked<CandidateCardService>;

  beforeEach(async () => {
    const preferences = createMock<ProfilePreferencesService>();

    screening = createMock<BoardScreeningService>();
    listings = createMock<ATSListingService>();
    candidates = createMock<SourceCandidateRepository>();
    sources = createMock<SourceRepository>();
    cards = createMock<CandidateCardService>();
    preferences.findAll.mockResolvedValue(PROFILES);
    screening.screen.mockResolvedValue(screened([READ, FRESH]));
    listings.passingRoles.mockResolvedValue([]);
    candidates.findCheckable.mockResolvedValue([candidate(1)]);
    candidates.storeCheck.mockResolvedValue(true);
    sources.findAll.mockResolvedValue([]);
    cards.queueCards.mockResolvedValue(0);
    moduleFixture = await Test.createTestingModule({
      providers: [
        CandidateCheckOrchestrator,
        { provide: BoardScreeningService, useValue: screening },
        { provide: ATSListingService, useValue: listings },
        { provide: ProfilePreferencesService, useValue: preferences },
        { provide: SourceCandidateRepository, useValue: candidates },
        { provide: SourceRepository, useValue: sources },
        { provide: CandidateCardService, useValue: cards }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(CandidateCheckOrchestrator);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('proposes a board where a position the LLM had not read fits, and stores every passing position as read', async () => {
    listings.passingRoles.mockResolvedValue([FRESH]);
    cards.queueCards.mockResolvedValue(1);

    const summary = await subjectUnderTest.check(false);

    expect(listings.passingRoles).toHaveBeenCalledWith(
      { kind: ATSKindEnum.GREENHOUSE, board: 'board1', region: ATSRegionEnum.MAIN },
      { company: 'Northwind', positions: [FRESH] },
      'Northwind',
      PROFILES
    );
    expect(candidates.storeCheck).toHaveBeenCalledWith(1, {
      source_candidate_company: 'Northwind',
      source_candidate_status: SourceCandidateStatusEnum.PROPOSED,
      source_candidate_positions: 12,
      source_candidate_matching: 1,
      source_candidate_unknown: 3,
      source_candidate_examples: ['Backend Lead — Haifa'],
      source_candidate_read_hashes: [positionHash(READ), positionHash(FRESH)],
      source_candidate_preferences_hash: preferencesHash(PROFILES)
    });
    expect(summary).toEqual({
      boards: 1,
      read: 1,
      asked: 1,
      failed: 0,
      skipped: 0,
      cards: 1,
      proposed: [
        {
          kind: ATSKindEnum.GREENHOUSE,
          board: 'board1',
          company: 'Northwind',
          positions: 12,
          matching: 1,
          unknown: 3,
          status: SourceCandidateStatusEnum.PROPOSED,
          candidateId: 1
        }
      ]
    });
  });

  it('asks the LLM nothing when every passing position was read', async () => {
    screening.screen.mockResolvedValue(screened([READ]));

    const summary = await subjectUnderTest.check(false);

    expect(listings.passingRoles).not.toHaveBeenCalled();
    expect(candidates.storeCheck).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ source_candidate_status: SourceCandidateStatusEnum.EMPTY, source_candidate_matching: 0 })
    );
    expect(summary).toMatchObject({ read: 1, asked: 0, proposed: [] });
  });

  it('reads every passing position again once the preferences have changed', async () => {
    candidates.findCheckable.mockResolvedValue([candidate(1, { source_candidate_preferences_hash: 'older' })]);

    const summary = await subjectUnderTest.check(false);

    expect(summary.asked).toBe(2);
  });

  it('leaves out a board that is a source already', async () => {
    sources.findAll.mockResolvedValue([{ source_url: 'https://job-boards.greenhouse.io/board1' } as SourceRowType]);

    await expect(subjectUnderTest.check(false)).resolves.toMatchObject({ boards: 0 });
    expect(screening.screen).not.toHaveBeenCalled();
  });

  it('stores the code of a board not read and goes on with the next one', async () => {
    candidates.findCheckable.mockResolvedValue([candidate(1), candidate(2)]);
    screening.screen.mockRejectedValueOnce(new CrawlError(CrawlErrorCodeEnum.FETCH_HTTP_ERROR, 'HTTP 404'));

    const summary = await subjectUnderTest.check(false);

    expect(candidates.storeFailure).toHaveBeenCalledWith(1, 'FETCH_HTTP_ERROR', true);
    expect(candidates.storeCheck).toHaveBeenCalledWith(2, expect.any(Object));
    expect(summary).toMatchObject({ read: 1, failed: 1, skipped: 0 });
  });

  it('leaves the rest of a system that refuses the crawler, and only that system, for the next check', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    candidates.findCheckable.mockResolvedValue([
      candidate(1),
      candidate(2),
      candidate(3),
      candidate(4, { source_candidate_ats_kind: ATSKindEnum.LEVER })
    ]);
    screening.screen.mockImplementation(async (board: IATSBoard) =>
      board.kind === ATSKindEnum.GREENHOUSE
        ? Promise.reject(new CrawlError(CrawlErrorCodeEnum.SOURCE_BLOCKED, 'HTTP 429'))
        : Promise.resolve(screened([READ]))
    );

    const summary = await subjectUnderTest.check(false);

    expect(candidates.storeFailure.mock.calls).toEqual([[1, 'SOURCE_BLOCKED', false]]);
    expect(candidates.storeCheck.mock.calls.map(([id]) => id)).toEqual([4]);
    expect(summary).toMatchObject({ boards: 4, read: 1, failed: 1, skipped: 2 });
    expect(warn).toHaveBeenCalledWith({ message: 'Candidate check stopped by the system', kind: ATSKindEnum.GREENHOUSE, skipped: 2 });
  });

  it('stores nothing when the LLM fails, so the next check asks again', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    listings.passingRoles.mockRejectedValue(new Error('LLM_OUTPUT_SCHEMA_INVALID: no match'));

    const summary = await subjectUnderTest.check(false);

    expect(candidates.storeCheck).not.toHaveBeenCalled();
    expect(candidates.storeFailure).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ read: 0, failed: 1, proposed: [] });
    expect(warn).toHaveBeenCalledWith({
      message: 'Candidate roles not read',
      candidate_id: 1,
      reason: 'LLM_OUTPUT_SCHEMA_INVALID: no match'
    });
  });

  it('stops when the LLM is out of funds, after the cards of the boards proposed before', async () => {
    candidates.findCheckable.mockResolvedValue([candidate(1), candidate(2), candidate(3)]);
    listings.passingRoles
      .mockResolvedValueOnce([FRESH])
      .mockRejectedValueOnce(outOfFundsError(OutOfFundsProviderEnum.ANTHROPIC, OutOfFundsReasonEnum.CREDIT));

    await expect(subjectUnderTest.check(false)).rejects.toThrow('LLM_OUT_OF_FUNDS');
    expect(screening.screen).toHaveBeenCalledTimes(2);
    expect(cards.queueCards).toHaveBeenCalledTimes(1);
  });

  it('does not propose a board the owner decided on during the check', async () => {
    listings.passingRoles.mockResolvedValue([FRESH]);
    candidates.storeCheck.mockResolvedValue(false);

    await expect(subjectUnderTest.check(false)).resolves.toMatchObject({ read: 1, proposed: [] });
  });

  it('judges but stores nothing and queues no card on a dry run', async () => {
    candidates.findCheckable.mockResolvedValue([candidate(1), candidate(2)]);
    screening.screen.mockRejectedValueOnce(new Error('HTTP 500'));
    listings.passingRoles.mockResolvedValue([FRESH]);

    const summary = await subjectUnderTest.check(true);

    expect(summary).toMatchObject({ failed: 1, cards: 0, proposed: [expect.objectContaining({ board: 'board2' })] });
    expect(candidates.storeCheck).not.toHaveBeenCalled();
    expect(candidates.storeFailure).not.toHaveBeenCalled();
    expect(cards.queueCards).not.toHaveBeenCalled();
  });

  it('reports progress per board', async () => {
    const progress = vi.fn();

    await subjectUnderTest.check(true, progress);

    expect(progress.mock.calls).toEqual([[{ stage: DiscoveryStageEnum.BOARD, done: 1, total: 1, board: 'greenhouse board1' }]]);
  });
});
