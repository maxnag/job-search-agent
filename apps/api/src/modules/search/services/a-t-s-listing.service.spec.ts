import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ATSKindEnum, ATSRegionEnum, RoleFamilyEnum, SeniorityLevelEnum, SourceFetchModeEnum, WorkModeEnum } from '@job-agent/shared';

import type { IATSClient, IATSListing, IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';
import { ATSClientRegistry } from '../../ats/services/a-t-s-client.registry.js';
import type { IListedVacancy } from '../../vacancies/interfaces/listed-vacancy.interface.js';
import { listingLink } from '../helpers/listing-memory.helper.js';
import type { IListedPosition } from '../interfaces/listed-position.interface.js';
import type { IListingLink } from '../interfaces/listing-link.interface.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import type { IProfilePreferencesEntry } from '../interfaces/profile-preferences-entry.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { ATSListingService } from './a-t-s-listing.service.js';
import { ListingExtractionService } from './listing-extraction.service.js';

const SOURCE = {
  source_id: 3,
  source_name: 'Northwind',
  source_url: 'https://job-boards.greenhouse.io/northwind',
  source_fetch_mode: SourceFetchModeEnum.ATS
} as SourceRowType;

const PROFILE: IProfilePreferencesEntry = {
  name: 'developer',
  preferences: {
    role_families: [RoleFamilyEnum.BACKEND],
    places: [{ country: 'IL', work_modes: [WorkModeEnum.HYBRID], excluded_cities: [] }],
    excluded_companies: ['Tailspin']
  }
};

const NO_MEMORY: IListingMemory = {
  vacancies: new Map(),
  notPostings: new Map(),
  staleNotPostings: new Map(),
  duplicates: new Map(),
  storedHashes: new Map()
};

const READ_AT = new Date('2026-11-28T10:00:00Z');

/**
 * Memory of a board whose vacancies the LLM has read
 *
 * @param {readonly IListedVacancy[]} vacancies
 *
 * @returns {IListingMemory}
 */
function memoryOf(vacancies: readonly IListedVacancy[]): IListingMemory {
  return { ...NO_MEMORY, vacancies: new Map(vacancies.map(vacancy => [vacancy.url, vacancy])) };
}

/**
 * A vacancy of the board the LLM read on an earlier scan
 *
 * @param {string} externalId
 * @param {Partial<IListedVacancy>} changes
 *
 * @returns {IListedVacancy}
 */
function readVacancy(externalId: string, changes: Partial<IListedVacancy> = {}): IListedVacancy {
  return {
    url: `https://job-boards.greenhouse.io/northwind/jobs/${externalId}`,
    title: 'Backend Engineer',
    company: 'Northwind',
    country: 'IL',
    city: 'Haifa',
    workMode: WorkModeEnum.HYBRID,
    roleFamily: RoleFamilyEnum.BACKEND,
    level: SeniorityLevelEnum.SENIOR,
    listingReadAt: READ_AT,
    ...changes
  };
}

/**
 * A position of a board
 *
 * @param {string} externalId
 * @param {Partial<IATSPosition>} changes
 *
 * @returns {IATSPosition}
 */
function position(externalId: string, changes: Partial<IATSPosition> = {}): IATSPosition {
  return {
    externalId,
    url: `https://job-boards.greenhouse.io/northwind/jobs/${externalId}`,
    title: 'Backend Engineer',
    country: 'IL',
    city: 'Haifa',
    workMode: WorkModeEnum.HYBRID,
    location: 'Haifa, Israel',
    department: 'R&D',
    ...changes
  };
}

/**
 * The link the LLM reads for a position of the board, as the memory hashes it
 *
 * @param {IATSPosition} board
 *
 * @returns {IListingLink}
 */
function boardLink(board: IATSPosition): IListingLink {
  return listingLink({
    url: board.url,
    text: board.title,
    context: [board.location, board.department, board.workMode].filter(value => !!value).join(' · ')
  });
}

describe('ATSListingService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ATSListingService;
  let listingExtraction: DeepMocked<ListingExtractionService>;
  let registry: DeepMocked<ATSClientRegistry>;
  let client: DeepMocked<IATSClient>;

  beforeEach(async () => {
    listingExtraction = createMock<ListingExtractionService>();
    registry = createMock<ATSClientRegistry>();
    client = createMock<IATSClient>();
    registry.findOne.mockReturnValue(client);
    moduleFixture = await Test.createTestingModule({
      providers: [
        ATSListingService,
        { provide: ListingExtractionService, useValue: listingExtraction },
        { provide: ATSClientRegistry, useValue: registry }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(ATSListingService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('fetch', () => {
    it('lists the board of the source through the client of its system', async () => {
      const listing: IATSListing = { company: 'Northwind', positions: [position('1')] };

      client.listPositions.mockResolvedValue(listing);

      await expect(subjectUnderTest.fetch(SOURCE)).resolves.toBe(listing);
      expect(registry.findOne).toHaveBeenCalledWith(ATSKindEnum.GREENHOUSE);
      expect(client.listPositions).toHaveBeenCalledWith(
        { kind: ATSKindEnum.GREENHOUSE, board: 'northwind', region: ATSRegionEnum.MAIN },
        undefined
      );
    });

    it('throws SOURCE_URL_NOT_ATS for a source whose link is not a supported board', async () => {
      await expect(subjectUnderTest.fetch({ ...SOURCE, source_url: 'https://careers.example.com/jobs' })).rejects.toThrow(
        'SOURCE_URL_NOT_ATS: source 3'
      );
    });
  });

  describe('fetchBoard', () => {
    it('passes the time limit to the client', async () => {
      client.listPositions.mockResolvedValue({ company: null, positions: [] });

      await subjectUnderTest.fetchBoard({ kind: ATSKindEnum.LEVER, board: 'Contoso', region: ATSRegionEnum.MAIN }, 8000);

      expect(registry.findOne).toHaveBeenCalledWith(ATSKindEnum.LEVER);
      expect(client.listPositions).toHaveBeenCalledWith({ kind: ATSKindEnum.LEVER, board: 'Contoso', region: ATSRegionEnum.MAIN }, 8000);
    });
  });

  describe('passingPositions and countPassing', () => {
    const listing: IATSListing = {
      company: 'Northwind',
      positions: [position('1'), position('2', { country: 'US' }), position('3', { workMode: WorkModeEnum.ONSITE })]
    };

    it('keeps the positions the profiles keep by place', () => {
      expect(subjectUnderTest.passingPositions(listing, 'Northwind', [PROFILE]).map(item => item.externalId)).toEqual(['1']);
      expect(subjectUnderTest.countPassing(listing, 'Northwind', [PROFILE])).toBe(1);
    });

    it('keeps a position open in several countries, put in the searched one', () => {
      const several = position('4', {
        country: 'FR',
        city: 'Paris',
        places: [
          { country: 'FR', city: 'Paris' },
          { country: 'IL', city: 'Haifa' }
        ]
      });

      expect(subjectUnderTest.passingPositions({ company: 'Northwind', positions: [several] }, 'Northwind', [PROFILE])).toEqual([
        expect.objectContaining({ externalId: '4', country: 'IL', city: 'Haifa' })
      ]);
    });

    it('drops every position of an excluded company', () => {
      expect(subjectUnderTest.countPassing(listing, 'Tailspin', [PROFILE])).toBe(0);
    });

    it('drops every position without profiles', () => {
      expect(subjectUnderTest.countPassing(listing, 'Northwind', [])).toBe(0);
    });
  });

  describe('passingRoles', () => {
    const BOARD = { kind: ATSKindEnum.GREENHOUSE, board: 'northwind', region: ATSRegionEnum.MAIN };

    /**
     * The reading the LLM gives of a position
     *
     * @param {IATSPosition} item
     * @param {RoleFamilyEnum} roleFamily
     *
     * @returns {IListedPosition}
     */
    function reading(item: IATSPosition, roleFamily: RoleFamilyEnum): IListedPosition {
      return {
        url: item.url,
        title: item.title,
        company: 'Northwind',
        country: null,
        city: null,
        workMode: null,
        roleFamily,
        level: SeniorityLevelEnum.SENIOR
      };
    }

    it('lets the LLM read the roles of the positions that pass by place only, and keeps the wanted roles', async () => {
      const backend = position('1');
      const sales = position('2', { title: 'Sales Manager' });
      const abroad = position('3', { country: 'US' });

      listingExtraction.classify.mockResolvedValue({
        positions: [reading(backend, RoleFamilyEnum.BACKEND), reading(sales, RoleFamilyEnum.OTHER)],
        notPostings: []
      });

      const passing = await subjectUnderTest.passingRoles(
        BOARD,
        { company: 'Northwind', positions: [backend, sales, abroad] },
        'Northwind',
        [PROFILE]
      );

      expect(passing.map(item => item.externalId)).toEqual(['1']);
      expect(listingExtraction.classify).toHaveBeenCalledWith(
        'https://job-boards.greenhouse.io/northwind',
        [expect.objectContaining({ url: backend.url }), expect.objectContaining({ url: sales.url })],
        'Northwind',
        false
      );
    });

    it('keeps a position the LLM gave no reading for — its role is unknown, as in a scan', async () => {
      listingExtraction.classify.mockResolvedValue({ positions: [], notPostings: [] });

      await expect(
        subjectUnderTest.passingRoles(BOARD, { company: 'Northwind', positions: [position('1')] }, 'Northwind', [PROFILE])
      ).resolves.toHaveLength(1);
    });

    it('asks the LLM nothing when no position passes by place', async () => {
      await expect(
        subjectUnderTest.passingRoles(BOARD, { company: 'Northwind', positions: [position('1', { country: 'US' })] }, 'Northwind', [
          PROFILE
        ])
      ).resolves.toEqual([]);
      expect(listingExtraction.classify).not.toHaveBeenCalled();
    });

    it('passes an LLM failure on', async () => {
      listingExtraction.classify.mockRejectedValue(new Error('LLM_OUTPUT_SCHEMA_INVALID: the answer does not match the schema'));

      await expect(
        subjectUnderTest.passingRoles(BOARD, { company: 'Northwind', positions: [position('1')] }, 'Northwind', [PROFILE])
      ).rejects.toThrow('LLM_OUTPUT_SCHEMA_INVALID');
    });
  });

  describe('classify', () => {
    it('sends only the kept positions to the LLM, without URLs, and merges its reading into the board data', async () => {
      const kept = position('1', { city: null, workMode: null, country: 'IL' });
      const abroad = position('2', { country: 'US', title: 'Frontend Engineer' });

      listingExtraction.classify.mockResolvedValue({
        positions: [
          {
            url: kept.url,
            title: 'Backend Engineer',
            company: 'Northwind',
            country: 'GB',
            city: 'Haifa',
            workMode: WorkModeEnum.HYBRID,
            roleFamily: RoleFamilyEnum.BACKEND,
            level: SeniorityLevelEnum.SENIOR
          }
        ],
        notPostings: []
      });

      const result = await subjectUnderTest.classify(
        SOURCE,
        { company: null, positions: [kept, abroad] },
        [
          {
            ...PROFILE,
            preferences: {
              ...PROFILE.preferences,
              places: [{ country: 'IL', work_modes: Object.values(WorkModeEnum), excluded_cities: [] }]
            }
          }
        ],
        NO_MEMORY
      );

      expect(listingExtraction.classify).toHaveBeenCalledWith(
        'https://job-boards.greenhouse.io/northwind',
        [{ url: kept.url, text: 'Backend Engineer', context: 'Haifa, Israel · R&D' }],
        'Northwind',
        false
      );
      expect(result.links).toBe(2);
      expect(result.positions).toEqual([
        {
          url: abroad.url,
          externalId: '2',
          title: 'Frontend Engineer',
          company: 'Northwind',
          country: 'US',
          city: 'Haifa',
          workMode: WorkModeEnum.HYBRID,
          roleFamily: null,
          level: null
        },
        {
          url: kept.url,
          externalId: '1',
          title: 'Backend Engineer',
          company: 'Northwind',
          country: 'IL',
          city: 'Haifa',
          workMode: WorkModeEnum.HYBRID,
          roleFamily: RoleFamilyEnum.BACKEND,
          level: SeniorityLevelEnum.SENIOR
        }
      ]);
    });

    it('scans a position open in several countries as one of the searched country', async () => {
      const several = position('1', {
        country: 'FR',
        city: 'Paris',
        places: [
          { country: 'FR', city: 'Paris' },
          { country: 'IL', city: 'Haifa' }
        ]
      });

      listingExtraction.classify.mockResolvedValue({ positions: [], notPostings: [] });

      const result = await subjectUnderTest.classify(SOURCE, { company: 'Northwind', positions: [several] }, [PROFILE], NO_MEMORY);

      expect(result.positions).toEqual([expect.objectContaining({ externalId: '1', country: 'IL', city: 'Haifa' })]);
      expect(listingExtraction.classify).toHaveBeenCalledWith(
        expect.any(String),
        [expect.objectContaining({ url: several.url })],
        'Northwind',
        false
      );
    });

    it('takes the company the board names, and keeps a position the LLM did not return, unclassified and read', async () => {
      listingExtraction.classify.mockResolvedValue({ positions: [], notPostings: [] });

      const result = await subjectUnderTest.classify(
        SOURCE,
        { company: ' Northwind Labs ', positions: [position('1')] },
        [PROFILE],
        NO_MEMORY
      );

      expect(listingExtraction.classify).toHaveBeenCalledWith(expect.any(String), expect.any(Array), 'Northwind Labs', false);
      expect(result).toEqual({
        pages: 1,
        links: 1,
        positions: [
          {
            url: position('1').url,
            externalId: '1',
            title: 'Backend Engineer',
            company: 'Northwind Labs',
            country: 'IL',
            city: 'Haifa',
            workMode: WorkModeEnum.HYBRID,
            roleFamily: null,
            level: null,
            listingReadAt: expect.any(Date) as Date
          }
        ],
        reused: 0,
        ignoredURLs: [],
        notPostings: [],
        readLinks: [boardLink(position('1'))],
        rememberedURLs: [],
        gaps: []
      });
    });

    it('takes a duplicate read before from its reading while the position is the same, and reads a changed one', async () => {
      const duplicate = { ...readVacancy('1'), company: 'Contoso', roleFamily: RoleFamilyEnum.QA };
      const memory = {
        ...NO_MEMORY,
        duplicates: new Map([[position('1').url, { hash: boardLink(position('1')).hash, position: duplicate }]])
      };

      listingExtraction.classify.mockResolvedValue({ positions: [], notPostings: [] });

      const result = await subjectUnderTest.classify(
        SOURCE,
        { company: null, positions: [position('1'), position('2')] },
        [PROFILE],
        memory
      );

      expect(listingExtraction.classify.mock.calls[0]?.[1].map(candidate => candidate.url)).toEqual([position('2').url]);
      expect(result).toMatchObject({ reused: 1, rememberedURLs: [position('1').url], readLinks: [boardLink(position('2'))] });
      expect(result.positions[0]).toMatchObject({ url: position('1').url, roleFamily: 'qa', listingReadAt: READ_AT });

      listingExtraction.classify.mockClear();
      await subjectUnderTest.classify(SOURCE, { company: null, positions: [position('1', { department: 'QA' })] }, [PROFILE], memory);

      expect(listingExtraction.classify.mock.calls[0]?.[1].map(candidate => candidate.url)).toEqual([position('1').url]);
    });

    it('asks the LLM nothing new for a board where every position is dropped', async () => {
      listingExtraction.classify.mockResolvedValue({ positions: [], notPostings: [] });

      const result = await subjectUnderTest.classify(
        SOURCE,
        { company: null, positions: [position('1', { country: 'US' })] },
        [PROFILE],
        NO_MEMORY
      );

      expect(listingExtraction.classify).toHaveBeenCalledWith(expect.any(String), [], 'Northwind', false);
      expect(result.positions).toHaveLength(1);
    });
  });
  describe('classify — readings of earlier scans', () => {
    beforeEach(() => {
      listingExtraction.classify.mockResolvedValue({ positions: [], notPostings: [] });
    });

    it('asks the LLM nothing new when every kept position was read under the same title', async () => {
      const result = await subjectUnderTest.classify(
        SOURCE,
        { company: null, positions: [position('1'), position('2', { title: 'Senior Backend Engineer' })] },
        [PROFILE],
        memoryOf([readVacancy('1'), readVacancy('2', { title: 'Senior Backend Engineer', level: SeniorityLevelEnum.SENIOR })])
      );

      expect(listingExtraction.classify).toHaveBeenCalledWith(expect.any(String), [], 'Northwind', false);
      expect(result.reused).toBe(2);
      expect(result.positions.map(item => [item.url, item.roleFamily, item.level, item.listingReadAt])).toEqual([
        [position('1').url, RoleFamilyEnum.BACKEND, SeniorityLevelEnum.SENIOR, READ_AT],
        [position('2').url, RoleFamilyEnum.BACKEND, SeniorityLevelEnum.SENIOR, READ_AT]
      ]);
    });

    it('takes a reading under a title that differs only in case and spaces', async () => {
      const result = await subjectUnderTest.classify(
        SOURCE,
        { company: null, positions: [position('1', { title: '  backend ENGINEER ' })] },
        [PROFILE],
        memoryOf([readVacancy('1')])
      );

      expect(result.reused).toBe(1);
      expect(result.positions[0]?.title).toBe('  backend ENGINEER ');
    });

    it('gives the LLM a position whose title changed and a new one', async () => {
      await subjectUnderTest.classify(
        SOURCE,
        { company: null, positions: [position('1', { title: 'Staff Backend Engineer' }), position('3')] },
        [PROFILE],
        memoryOf([readVacancy('1')])
      );

      expect(listingExtraction.classify.mock.calls[0]?.[1].map(candidate => candidate.text)).toEqual([
        'Staff Backend Engineer',
        'Backend Engineer'
      ]);
    });

    it('keeps the place of the board and fills only what the board left out from the reading', async () => {
      const result = await subjectUnderTest.classify(
        SOURCE,
        { company: null, positions: [position('1', { city: null, workMode: null })] },
        [{ ...PROFILE, preferences: { ...PROFILE.preferences, places: [{ country: 'IL', work_modes: [], excluded_cities: [] }] } }],
        memoryOf([readVacancy('1', { country: 'GB', city: 'Tel Aviv', workMode: WorkModeEnum.REMOTE })])
      );

      expect(result.positions[0]).toMatchObject({ country: 'IL', city: 'Tel Aviv', workMode: WorkModeEnum.REMOTE });
    });

    it('never takes a reading for a position dropped by place — it stays unclassified', async () => {
      const result = await subjectUnderTest.classify(
        SOURCE,
        { company: null, positions: [position('1', { country: 'US' })] },
        [PROFILE],
        memoryOf([readVacancy('1')])
      );

      expect(result.reused).toBe(0);
      expect(result.positions).toEqual([expect.objectContaining({ roleFamily: null, level: null })]);
      expect(result.positions[0]?.listingReadAt).toBeUndefined();
    });

    it('keeps every position of an answer that named none, read and unclassified, and warns', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      const result = await subjectUnderTest.classify(
        SOURCE,
        { company: null, positions: [position('1'), position('2')] },
        [PROFILE],
        NO_MEMORY
      );

      expect(result.positions).toHaveLength(2);
      expect(result.positions.every(item => item.roleFamily === null && item.listingReadAt instanceof Date)).toBe(true);
      expect(warn).toHaveBeenCalledWith({
        message: 'Board answer named no posting, positions kept unclassified',
        source_id: 3,
        unclassified: 2
      });
      warn.mockRestore();
    });

    it('does not warn for a board with nothing left for the LLM', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      await subjectUnderTest.classify(SOURCE, { company: null, positions: [position('1')] }, [PROFILE], memoryOf([readVacancy('1')]));

      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    });

    it('stores no link of a board as not a posting', async () => {
      const result = await subjectUnderTest.classify(SOURCE, { company: null, positions: [position('1')] }, [PROFILE], NO_MEMORY);

      expect(result).toMatchObject({ ignoredURLs: [], notPostings: [] });
    });
  });
});
