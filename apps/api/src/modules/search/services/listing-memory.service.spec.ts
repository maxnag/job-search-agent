import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { RoleFamilyEnum, SeniorityLevelEnum, WorkModeEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import type { IListedVacancy } from '../../vacancies/interfaces/listed-vacancy.interface.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { ListingLinkRepository } from '../repositories/listing-link.repository.js';
import { ListingMemoryService } from './listing-memory.service.js';

const DAY_MS = 86_400_000;

const ABOUT = { url: 'https://careers.example.com/about', hash: 'a'.repeat(64), reading: null };

const BLOG = { url: 'https://careers.example.com/blog', hash: 'b'.repeat(64), reading: null };

const READING = {
  title: 'QA Engineer',
  company: 'Contoso',
  country: 'IL',
  city: null,
  workMode: null,
  roleFamily: RoleFamilyEnum.QA,
  level: null
};

const DUPLICATE = { url: 'https://careers.example.com/jobs/9', hash: 'd'.repeat(64), reading: READING };

const STORED_JOB: IListedVacancy = {
  url: 'https://careers.example.com/jobs/1',
  title: 'Backend Developer',
  company: 'Northwind',
  country: 'IL',
  city: 'Haifa',
  workMode: WorkModeEnum.HYBRID,
  roleFamily: RoleFamilyEnum.BACKEND,
  level: SeniorityLevelEnum.SENIOR,
  listingReadAt: new Date('2026-11-28T10:00:00Z')
};

describe('ListingMemoryService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ListingMemoryService;
  let vacancies: DeepMocked<VacancyRepository>;
  let listingLinks: DeepMocked<ListingLinkRepository>;

  beforeEach(async () => {
    vacancies = createMock<VacancyRepository>();
    listingLinks = createMock<ListingLinkRepository>();
    vacancies.findListedBySource.mockResolvedValue([]);
    listingLinks.findBySource.mockResolvedValue([]);
    moduleFixture = await Test.createTestingModule({
      providers: [
        ListingMemoryService,
        { provide: VacancyRepository, useValue: vacancies },
        { provide: ListingLinkRepository, useValue: listingLinks },
        { provide: ConfigService, useValue: createConfigMock({ LISTING_LINK_FORGET_MS: 604_800_000 }) }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(ListingMemoryService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('findOne', () => {
    it('gives the vacancies read before by URL and the links not postings, fresh and stale apart', async () => {
      vacancies.findListedBySource.mockResolvedValue([STORED_JOB]);
      listingLinks.findBySource.mockResolvedValue([
        { ...ABOUT, readAt: new Date(Date.now() - DAY_MS) },
        { ...BLOG, readAt: new Date(Date.now() - 8 * DAY_MS) }
      ]);

      await expect(subjectUnderTest.findOne(1, [STORED_JOB.url])).resolves.toEqual({
        vacancies: new Map([[STORED_JOB.url, STORED_JOB]]),
        notPostings: new Map([[ABOUT.url, ABOUT.hash]]),
        staleNotPostings: new Map([[BLOG.url, BLOG.hash]]),
        duplicates: new Map(),
        storedHashes: new Map([
          [ABOUT.url, ABOUT.hash],
          [BLOG.url, BLOG.hash]
        ])
      });
      expect(vacancies.findListedBySource).toHaveBeenCalledWith(1, [STORED_JOB.url]);
      expect(listingLinks.findBySource).toHaveBeenCalledWith(1);
    });

    it('takes a link read just within LISTING_LINK_FORGET_MS for fresh, one just past it for stale', async () => {
      listingLinks.findBySource.mockResolvedValue([
        { ...ABOUT, readAt: new Date(Date.now() - 7 * DAY_MS + 60_000) },
        { ...BLOG, readAt: new Date(Date.now() - 7 * DAY_MS - 60_000) }
      ]);

      const memory = await subjectUnderTest.findOne(1, []);

      expect([...memory.notPostings.keys()]).toEqual([ABOUT.url]);
      expect([...memory.staleNotPostings.keys()]).toEqual([BLOG.url]);
    });

    it('gives an empty memory to a source scanned for the first time', async () => {
      await expect(subjectUnderTest.findOne(1, [STORED_JOB.url])).resolves.toEqual({
        vacancies: new Map(),
        notPostings: new Map(),
        staleNotPostings: new Map(),
        duplicates: new Map(),
        storedHashes: new Map()
      });
    });

    it('gives a fresh duplicate as a position with its reading and the time of it, and forgets a stale one', async () => {
      const readAt = new Date(Date.now() - DAY_MS);
      const stale = { ...DUPLICATE, url: 'https://careers.example.com/jobs/10', readAt: new Date(Date.now() - 8 * DAY_MS) };

      listingLinks.findBySource.mockResolvedValue([{ ...DUPLICATE, readAt }, stale]);

      const memory = await subjectUnderTest.findOne(1, []);

      expect(memory.duplicates).toEqual(
        new Map([[DUPLICATE.url, { hash: DUPLICATE.hash, position: { ...READING, url: DUPLICATE.url, listingReadAt: readAt } }]])
      );
      expect(memory.notPostings.size + memory.staleNotPostings.size).toBe(0);
      expect([...memory.storedHashes.keys()]).toEqual([DUPLICATE.url, stale.url]);
    });
  });
});
