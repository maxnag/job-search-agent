import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SourceFetchModeEnum, WorkModeEnum } from '@job-agent/shared';

import type { IATSListing } from '../../ats/interfaces/a-t-s-client.interface.js';
import type { IListingExtraction } from '../interfaces/listing-extraction.interface.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';
import { ATSListingService } from '../services/a-t-s-listing.service.js';
import { ListingMemoryService } from '../services/listing-memory.service.js';
import { ATSListingReader } from './a-t-s-listing.reader.js';

const SOURCE = {
  source_id: 3,
  source_name: 'Northwind',
  source_url: 'https://job-boards.greenhouse.io/northwind',
  source_fetch_mode: SourceFetchModeEnum.ATS
} as SourceRowType;

const BOARD: IATSListing = {
  company: 'Northwind',
  positions: [
    {
      externalId: '7',
      url: 'https://job-boards.greenhouse.io/northwind/jobs/7',
      title: 'Backend Engineer',
      country: 'IL',
      city: 'Haifa',
      workMode: WorkModeEnum.HYBRID,
      location: 'Haifa',
      department: null
    }
  ]
};

const MEMORY: IListingMemory = {
  vacancies: new Map(),
  notPostings: new Map(),
  staleNotPostings: new Map(),
  duplicates: new Map(),
  storedHashes: new Map()
};

const EXTRACTION: IListingExtraction = {
  pages: 1,
  links: 1,
  positions: [],
  reused: 0,
  ignoredURLs: [],
  notPostings: [],
  readLinks: [],
  rememberedURLs: [],
  gaps: []
};

const PROFILES = [{ name: 'developer', preferences: { role_families: [], places: [], excluded_companies: [] } }];

describe('ATSListingReader (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ATSListingReader;
  let atsListing: DeepMocked<ATSListingService>;
  let memory: DeepMocked<ListingMemoryService>;

  beforeEach(async () => {
    atsListing = createMock<ATSListingService>();
    memory = createMock<ListingMemoryService>();
    memory.findOne.mockResolvedValue(MEMORY);
    moduleFixture = await Test.createTestingModule({
      providers: [
        ATSListingReader,
        { provide: ATSListingService, useValue: atsListing },
        { provide: ListingMemoryService, useValue: memory }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(ATSListingReader);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('reads the boards and closes the vacancies a board no longer lists', () => {
    expect(subjectUnderTest.modes).toEqual(['ats']);
    expect(subjectUnderTest.closesUnseen).toBe(true);
  });

  describe('fetch', () => {
    it('fetches the board of the source', async () => {
      atsListing.fetch.mockResolvedValue(BOARD);

      await expect(subjectUnderTest.fetch(SOURCE)).resolves.toBe(BOARD);
      expect(atsListing.fetch).toHaveBeenCalledWith(SOURCE);
    });

    it('passes a failure of the board on', async () => {
      atsListing.fetch.mockRejectedValue(new Error('SOURCE_URL_NOT_ATS: source 3'));

      await expect(subjectUnderTest.fetch(SOURCE)).rejects.toThrow('SOURCE_URL_NOT_ATS');
    });
  });

  describe('read', () => {
    it('classifies the board with the profiles and what earlier scans read of its positions', async () => {
      atsListing.classify.mockResolvedValue(EXTRACTION);

      const context = {
        source: SOURCE,
        request: { sourceId: 3 },
        profiles: PROFILES,
        hasOpenVacancies: false,
        isSwitchedOff: () => Promise.resolve(false)
      };

      await expect(subjectUnderTest.read(context, BOARD)).resolves.toBe(EXTRACTION);
      expect(memory.findOne).toHaveBeenCalledWith(3, ['https://job-boards.greenhouse.io/northwind/jobs/7']);
      expect(atsListing.classify).toHaveBeenCalledWith(SOURCE, BOARD, PROFILES, MEMORY);
    });
  });
});
