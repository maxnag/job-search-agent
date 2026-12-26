import { setTimeout as sleep } from 'node:timers/promises';

import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ATSKindEnum, ATSRegionEnum, RoleFamilyEnum, SourceCandidateStatusEnum, WorkModeEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import type { IATSBoard } from '../../ats/interfaces/a-t-s-board.interface.js';
import type { IATSListing, IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import type { IProfilePreferencesEntry } from '../../search/interfaces/profile-preferences-entry.interface.js';
import type { SourceRowType } from '../../search/interfaces/source-row.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import { ATSListingService } from '../../search/services/a-t-s-listing.service.js';
import { ProfilePreferencesService } from '../../search/services/profile-preferences.service.js';
import { BraveSearchClient } from '../clients/brave-search.client.js';
import { DiscoveryStageEnum } from '../enums/discovery-stage.enum.js';
import { positionHash, preferencesHash } from '../helpers/position-hash.helper.js';
import type { SourceCandidateRowType } from '../interfaces/source-candidate-row.interface.js';
import { SourceCandidateRepository } from '../repositories/source-candidate.repository.js';
import { BoardScreeningService } from './board-screening.service.js';
import { CandidateCardService } from './candidate-card.service.js';
import { DiscoveryPositionService } from './discovery-position.service.js';
import { DiscoveryOrchestrator } from './discovery.orchestrator.js';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(() => Promise.resolve()) }));

const PROFILE: IProfilePreferencesEntry = {
  name: 'developer',
  preferences: {
    role_families: [RoleFamilyEnum.BACKEND],
    places: [{ country: 'IL', work_modes: [WorkModeEnum.HYBRID], excluded_cities: [] }],
    excluded_companies: []
  }
};

const NORTHWIND = 'https://job-boards.greenhouse.io/northwind/jobs/1';

const CONTOSO = 'https://jobs.lever.co/Contoso/a1';

const FABRIKAM = 'https://www.comeet.com/jobs/fabrikam/A1.00B/backend/C2.D41';

/**
 * A position of a board
 *
 * @param {string} title
 * @param {Partial<IATSPosition>} changes
 *
 * @returns {IATSPosition}
 */
function position(title: string, changes: Partial<IATSPosition> = {}): IATSPosition {
  return {
    externalId: title,
    url: `https://example.com/${title}`,
    title,
    country: 'IL',
    city: 'Haifa',
    workMode: WorkModeEnum.HYBRID,
    location: 'Haifa',
    department: null,
    ...changes
  };
}

/**
 * A known candidate row
 *
 * @param {Partial<SourceCandidateRowType>} changes
 *
 * @returns {SourceCandidateRowType}
 */
function candidate(changes: Partial<SourceCandidateRowType>): SourceCandidateRowType {
  return {
    source_candidate_id: 1,
    source_candidate_ats_kind: ATSKindEnum.LEVER,
    source_candidate_ats_region: ATSRegionEnum.MAIN,
    source_candidate_board: 'Contoso',
    source_candidate_status: SourceCandidateStatusEnum.IGNORED,
    ...changes
  } as SourceCandidateRowType;
}

describe('DiscoveryOrchestrator (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: DiscoveryOrchestrator;
  let brave: DeepMocked<BraveSearchClient>;
  let listings: DeepMocked<ATSListingService>;
  let preferences: DeepMocked<ProfilePreferencesService>;
  let cards: DeepMocked<CandidateCardService>;
  let places: DeepMocked<DiscoveryPositionService>;
  let candidates: DeepMocked<SourceCandidateRepository>;
  let sources: DeepMocked<SourceRepository>;
  let env: Record<string, unknown>;

  beforeEach(async () => {
    brave = createMock<BraveSearchClient>();
    listings = createMock<ATSListingService>();
    preferences = createMock<ProfilePreferencesService>();
    cards = createMock<CandidateCardService>();
    places = createMock<DiscoveryPositionService>();
    places.read.mockResolvedValue(0);
    candidates = createMock<SourceCandidateRepository>();
    sources = createMock<SourceRepository>();
    env = { DISCOVER_MAX_QUERIES: 1, DISCOVER_BOARD_TIMEOUT_MS: 8000 };
    preferences.findAll.mockResolvedValue([PROFILE]);
    brave.search.mockResolvedValue([NORTHWIND]);
    sources.findAll.mockResolvedValue([]);
    candidates.findAll.mockResolvedValue([]);
    candidates.upsert.mockImplementation(values => Promise.resolve({ ...candidate({}), ...values, source_candidate_id: 40 }));
    cards.queueCards.mockResolvedValue(0);
    listings.fetchBoard.mockResolvedValue({ company: 'Northwind', positions: [position('Backend Engineer')] });
    listings.passingPositions.mockImplementation((listing: IATSListing) =>
      listing.positions.filter(item => item.title.includes('Backend'))
    );
    listings.passingRoles.mockImplementation(async (_board: IATSBoard, listing: IATSListing) =>
      Promise.resolve(listing.positions.filter(item => item.title.includes('Backend')))
    );
    moduleFixture = await Test.createTestingModule({
      providers: [
        DiscoveryOrchestrator,
        BoardScreeningService,
        { provide: BraveSearchClient, useValue: brave },
        { provide: ATSListingService, useValue: listings },
        { provide: ProfilePreferencesService, useValue: preferences },
        { provide: CandidateCardService, useValue: cards },
        { provide: DiscoveryPositionService, useValue: places },
        { provide: SourceCandidateRepository, useValue: candidates },
        { provide: SourceRepository, useValue: sources },
        { provide: ConfigService, useValue: createConfigMock(new Proxy({}, { get: (_target, key: string) => env[key] })) }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(DiscoveryOrchestrator);
  });

  afterEach(async () => {
    await moduleFixture.close();
    vi.restoreAllMocks();
    vi.mocked(sleep).mockClear();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('isEnabled', () => {
    it.each([true, false])('follows the search client: %s', enabled => {
      brave.isEnabled.mockReturnValue(enabled);

      expect(subjectUnderTest.isEnabled()).toBe(enabled);
    });
  });

  describe('discover', () => {
    it('stores a new board with its counts and examples, and returns it in the summary', async () => {
      listings.fetchBoard.mockResolvedValue({
        company: ' Northwind ',
        positions: [
          position('Backend Engineer'),
          position('Backend Lead', { location: null }),
          position('Backend Architect'),
          position('Senior Backend'),
          position('Designer'),
          position('Backend Remote', { country: null, location: 'Somewhere' })
        ]
      });

      const summary = await subjectUnderTest.discover(false);

      expect(brave.search).toHaveBeenCalledWith({ query: 'site:comeet.com/jobs Israel "backend"', page: 0 });
      expect(listings.fetchBoard).toHaveBeenCalledWith(
        { kind: ATSKindEnum.GREENHOUSE, board: 'northwind', region: ATSRegionEnum.MAIN },
        8000
      );
      expect(candidates.upsert).toHaveBeenCalledWith({
        source_candidate_ats_kind: ATSKindEnum.GREENHOUSE,
        source_candidate_ats_region: ATSRegionEnum.MAIN,
        source_candidate_board: 'northwind',
        source_candidate_company: 'Northwind',
        source_candidate_status: SourceCandidateStatusEnum.PROPOSED,
        source_candidate_positions: 6,
        source_candidate_matching: 4,
        source_candidate_unknown: 1,
        source_candidate_examples: ['Backend Engineer — Haifa', 'Backend Lead', 'Backend Architect — Haifa'],
        source_candidate_read_hashes: [
          position('Backend Engineer'),
          position('Backend Lead', { location: null }),
          position('Backend Architect'),
          position('Senior Backend')
        ].map(item => positionHash(item)),
        source_candidate_preferences_hash: preferencesHash([PROFILE])
      });
      expect(summary).toEqual({
        queries: 1,
        boards: 1,
        known: 0,
        failed: 0,
        cards: 0,
        discovered: [
          {
            kind: ATSKindEnum.GREENHOUSE,
            board: 'northwind',
            company: 'Northwind',
            positions: 6,
            matching: 4,
            unknown: 1,
            status: SourceCandidateStatusEnum.PROPOSED,
            candidateId: 40
          }
        ]
      });
    });

    it('stores a board where nothing passes as empty, named after the board when the system gives no company', async () => {
      listings.fetchBoard.mockResolvedValue({ company: null, positions: [position('Designer')] });

      const summary = await subjectUnderTest.discover(false);

      expect(summary.discovered[0]).toEqual(
        expect.objectContaining({ company: 'northwind', matching: 0, status: SourceCandidateStatusEnum.EMPTY })
      );
      expect(candidates.upsert).toHaveBeenCalledWith(expect.objectContaining({ source_candidate_examples: [] }));
    });

    it('counts only the positions whose role the profiles want, read from the titles that pass by place', async () => {
      listings.fetchBoard.mockResolvedValue({
        company: 'Northwind',
        positions: [position('Backend Engineer'), position('Backend Sales Manager'), position('Designer')]
      });
      listings.passingRoles.mockImplementation(async (_board: IATSBoard, listing: IATSListing) =>
        Promise.resolve(listing.positions.filter(item => item.title === 'Backend Engineer'))
      );

      await subjectUnderTest.discover(false);

      expect(listings.passingRoles).toHaveBeenCalledWith(
        { kind: ATSKindEnum.GREENHOUSE, board: 'northwind', region: ATSRegionEnum.MAIN },
        expect.objectContaining({ company: 'Northwind' }),
        'Northwind',
        expect.any(Array)
      );
      expect(candidates.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ source_candidate_matching: 1, source_candidate_examples: ['Backend Engineer — Haifa'] })
      );
    });

    it('counts a board by place only when the LLM fails to read its roles, and warns', async () => {
      const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      listings.fetchBoard.mockResolvedValue({ company: 'Northwind', positions: [position('Backend Engineer'), position('Backend Sales')] });
      listings.passingRoles.mockRejectedValue(new Error('LLM_OUTPUT_SCHEMA_INVALID: the answer does not match the schema'));

      await subjectUnderTest.discover(false);

      expect(candidates.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ source_candidate_status: SourceCandidateStatusEnum.PROPOSED, source_candidate_matching: 2 })
      );
      expect(warnSpy).toHaveBeenCalledWith({
        message: 'Board roles not read, counted by place only',
        kind: ATSKindEnum.GREENHOUSE,
        board: 'northwind',
        reason: 'LLM_OUTPUT_SCHEMA_INVALID: the answer does not match the schema'
      });
    });

    it('stores nothing and queues no card on a dry run', async () => {
      const summary = await subjectUnderTest.discover(true);

      expect(candidates.upsert).not.toHaveBeenCalled();
      expect(cards.queueCards).not.toHaveBeenCalled();
      expect(summary.cards).toBe(0);
      expect(summary.discovered[0]).not.toHaveProperty('candidateId');
    });

    it('reads one board once, whatever the links and queries that lead to it', async () => {
      env['DISCOVER_MAX_QUERIES'] = 2;
      brave.search.mockResolvedValue([NORTHWIND, 'https://boards.greenhouse.io/Northwind', 'https://careers.example.com/jobs']);

      const summary = await subjectUnderTest.discover(true);

      expect(summary.boards).toBe(1);
      expect(listings.fetchBoard).toHaveBeenCalledTimes(1);
    });

    it('pauses between search queries, not before the first', async () => {
      env['DISCOVER_MAX_QUERIES'] = 3;

      await subjectUnderTest.discover(true);

      expect(brave.search).toHaveBeenCalledTimes(3);
      expect(sleep).toHaveBeenCalledTimes(2);
      expect(sleep).toHaveBeenCalledWith(1000);
    });

    it('skips the boards of sources and every known candidate, an empty one included', async () => {
      brave.search.mockResolvedValue([NORTHWIND, CONTOSO, FABRIKAM, 'https://jobs.lever.co/Litware/b1', 'https://jobs.lever.co/Adatum/c1']);
      sources.findAll.mockResolvedValue([{ source_url: 'https://job-boards.greenhouse.io/northwind' } as SourceRowType]);
      candidates.findAll.mockResolvedValue([
        candidate({ source_candidate_board: 'Contoso', source_candidate_status: SourceCandidateStatusEnum.IGNORED }),
        candidate({ source_candidate_ats_kind: ATSKindEnum.COMEET, source_candidate_board: 'fabrikam-labs/a1.00b' }),
        candidate({
          source_candidate_board: 'Litware',
          source_candidate_status: SourceCandidateStatusEnum.EMPTY
        })
      ]);

      const summary = await subjectUnderTest.discover(true);

      expect(summary.boards).toBe(5);
      expect(summary.known).toBe(4);
      expect(listings.fetchBoard).toHaveBeenCalledTimes(1);
      expect(listings.fetchBoard).toHaveBeenCalledWith({ kind: ATSKindEnum.LEVER, board: 'Adatum', region: ATSRegionEnum.MAIN }, 8000);
    });

    it('counts a board that cannot be read as failed and goes on with the others', async () => {
      const debugSpy = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);

      brave.search.mockResolvedValue([NORTHWIND, 'https://job-boards.greenhouse.io/tailspin/jobs/2']);
      listings.fetchBoard.mockRejectedValueOnce(new Error('HTTP 404')).mockResolvedValueOnce({ company: 'Tailspin', positions: [] });

      const summary = await subjectUnderTest.discover(true);

      expect(summary.failed).toBe(1);
      expect(summary.discovered.map(board => board.board)).toEqual(['tailspin']);
      expect(debugSpy).toHaveBeenCalledWith(expect.objectContaining({ message: 'Board not read', board: 'northwind', reason: 'HTTP 404' }));
    });

    it('stores a new board it could not read under the code of the error, but not on a dry run', async () => {
      listings.fetchBoard.mockRejectedValue(new Error('FETCH_HTTP_ERROR: HTTP 404'));

      await subjectUnderTest.discover(true);

      expect(candidates.createUnread).not.toHaveBeenCalled();

      await subjectUnderTest.discover(false);

      expect(candidates.createUnread).toHaveBeenCalledWith(
        { kind: ATSKindEnum.GREENHOUSE, board: 'northwind', region: ATSRegionEnum.MAIN },
        'FETCH_HTTP_ERROR'
      );
    });

    it('warns about a failed search query and goes on', async () => {
      const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      env['DISCOVER_MAX_QUERIES'] = 2;
      brave.search.mockRejectedValueOnce(new Error('BRAVE_SEARCH_FAILED: HTTP 500')).mockResolvedValueOnce([NORTHWIND]);

      const summary = await subjectUnderTest.discover(true);

      expect(summary.boards).toBe(1);
      expect(warnSpy).toHaveBeenCalledWith({ message: 'Search query failed', reason: 'BRAVE_SEARCH_FAILED: HTTP 500' });
    });

    it.each(['BRAVE_SEARCH_DISABLED', 'BRAVE_SEARCH_UNAUTHORIZED', 'BRAVE_SEARCH_RATE_LIMITED'])(
      'stops the whole run on %s',
      async code => {
        brave.search.mockRejectedValue(new Error(`${code}: reason`));

        await expect(subjectUnderTest.discover(false)).rejects.toThrow(code);
        expect(listings.fetchBoard).not.toHaveBeenCalled();
      }
    );

    it('reports progress per query and per board', async () => {
      const progress = vi.fn();

      await subjectUnderTest.discover(true, progress);

      expect(progress.mock.calls).toEqual([
        [{ stage: DiscoveryStageEnum.QUERY, done: 1, total: 1 }],
        [{ stage: DiscoveryStageEnum.BOARD, done: 1, total: 1, board: 'greenhouse northwind' }]
      ]);
    });

    it('goes on from where the last run stopped, round the end of the list, and remembers the next place', async () => {
      env['DISCOVER_MAX_QUERIES'] = 3;
      places.read.mockResolvedValue(6);

      await subjectUnderTest.discover(false);

      expect(brave.search.mock.calls.map(([step]) => step)).toEqual([
        { query: 'site:lever.co Israel "backend"', page: 1 },
        { query: 'site:apply.workable.com Israel "backend"', page: 1 },
        { query: 'site:comeet.com/jobs Israel "backend"', page: 0 }
      ]);
      expect(places.store).toHaveBeenCalledWith(1);
    });

    it('moves on past one failed search', async () => {
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      env['DISCOVER_MAX_QUERIES'] = 2;
      brave.search.mockRejectedValueOnce(new Error('BRAVE_SEARCH_FAILED: HTTP 500')).mockResolvedValueOnce([]);

      await subjectUnderTest.discover(false);

      expect(places.store).toHaveBeenCalledWith(2);
    });

    it('keeps its place on a dry run, when every search failed and when the run stops', async () => {
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      await subjectUnderTest.discover(true);

      brave.search.mockRejectedValue(new Error('BRAVE_SEARCH_FAILED: HTTP 500'));
      await subjectUnderTest.discover(false);

      brave.search.mockRejectedValue(new Error('BRAVE_SEARCH_OUT_OF_FUNDS: no credit'));
      await expect(subjectUnderTest.discover(false)).rejects.toThrow('BRAVE_SEARCH_OUT_OF_FUNDS');

      expect(places.store).not.toHaveBeenCalled();
    });

    it('leaves the rest of a system that refuses the crawler for the daily check', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      brave.search.mockResolvedValue([NORTHWIND, 'https://job-boards.greenhouse.io/tailspin/jobs/2', CONTOSO]);
      listings.fetchBoard.mockImplementation(async (board: IATSBoard) =>
        board.kind === ATSKindEnum.GREENHOUSE
          ? Promise.reject(new CrawlError(CrawlErrorCodeEnum.SOURCE_BLOCKED, 'HTTP 429'))
          : Promise.resolve({ company: 'Contoso', positions: [] })
      );

      const summary = await subjectUnderTest.discover(false);

      expect(listings.fetchBoard).toHaveBeenCalledTimes(2);
      expect(candidates.createUnread.mock.calls.map(([board, code]) => [board.board, code])).toEqual([
        ['northwind', 'SOURCE_BLOCKED'],
        ['tailspin', 'SOURCE_BLOCKED']
      ]);
      expect(summary).toMatchObject({ boards: 3, failed: 2 });
      expect(summary.discovered.map(board => board.board)).toEqual(['Contoso']);
      expect(warn).toHaveBeenCalledWith({ message: 'Discovery stopped by the system', kind: ATSKindEnum.GREENHOUSE, skipped: 1 });
    });

    it('has the cards of the proposed boards queued and counts them', async () => {
      cards.queueCards.mockResolvedValue(2);

      const summary = await subjectUnderTest.discover(false);

      expect(cards.queueCards).toHaveBeenCalledTimes(1);
      expect(summary.cards).toBe(2);
    });
  });
});
