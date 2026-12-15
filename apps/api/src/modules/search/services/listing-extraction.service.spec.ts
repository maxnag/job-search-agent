import { readFile } from 'node:fs/promises';

import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { LLMStepEnum, RoleFamilyEnum, SeniorityLevelEnum, WorkModeEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { LLMClient } from '../../llm/clients/l-l-m.client.js';
import { ListingGapEnum } from '../enums/listing-gap.enum.js';
import { listingLink } from '../helpers/listing-memory.helper.js';
import type { ILinkCandidate } from '../interfaces/link-candidate.interface.js';
import type { IListingLinks } from '../interfaces/listing-links.interface.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import { type VacancyListingType, vacancyListingSchema } from '../schemas/vacancy-listing.schema.js';
import { ListingExtractionService } from './listing-extraction.service.js';

const PROMPT_URL = new URL('../prompts/vacancy-listing.md', import.meta.url);

const LISTING: IListingLinks = {
  url: 'https://careers.example.com/jobs',
  pages: 2,
  candidates: [
    { url: 'https://careers.example.com/jobs/1', text: 'Senior Backend Developer', context: '' },
    { url: 'https://careers.example.com/jobs/2', text: 'QA Engineer', context: '' },
    { url: 'https://careers.example.com/about', text: 'About', context: '' }
  ],
  gaps: []
};

const NO_MEMORY: IListingMemory = {
  vacancies: new Map(),
  notPostings: new Map(),
  staleNotPostings: new Map(),
  duplicates: new Map(),
  storedHashes: new Map()
};

/**
 * A position of the LLM answer
 *
 * @param {Partial<VacancyListingType['positions'][number]>} changes
 *
 * @returns {VacancyListingType['positions'][number]}
 */
function listed(changes: Partial<VacancyListingType['positions'][number]> = {}): VacancyListingType['positions'][number] {
  return {
    link: 0,
    title: 'Senior Backend Developer',
    company: null,
    country: 'il',
    city: 'Haifa',
    work_mode: WorkModeEnum.HYBRID,
    role_family: RoleFamilyEnum.BACKEND,
    level: SeniorityLevelEnum.SENIOR,
    ...changes
  };
}

describe('ListingExtractionService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ListingExtractionService;
  let llm: DeepMocked<LLMClient>;

  beforeEach(async () => {
    llm = createMock<LLMClient>();
    moduleFixture = await Test.createTestingModule({
      providers: [
        ListingExtractionService,
        { provide: LLMClient, useValue: llm },
        { provide: ConfigService, useValue: createConfigMock({ LISTING_MAX_LINKS: 100, LISTING_BATCH_SIZE: 100 }) }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(ListingExtractionService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('asks the listing step with the numbered links fenced as data and maps the numbers back to URLs', async () => {
    llm.generateBySchema.mockResolvedValue({ data: { positions: [listed()] }, model: 'claude-haiku-5-5' });

    const result = await subjectUnderTest.extract(LISTING, 'Northwind', NO_MEMORY, true);

    expect(result).toEqual({
      pages: 2,
      links: 3,
      positions: [
        {
          url: 'https://careers.example.com/jobs/1',
          title: 'Senior Backend Developer',
          company: 'Northwind',
          country: 'IL',
          city: 'Haifa',
          workMode: WorkModeEnum.HYBRID,
          roleFamily: RoleFamilyEnum.BACKEND,
          level: SeniorityLevelEnum.SENIOR,
          listingReadAt: expect.any(Date) as Date
        }
      ],
      reused: 0,
      ignoredURLs: [],
      notPostings: [
        { url: 'https://careers.example.com/jobs/2', hash: expect.any(String) as string },
        { url: 'https://careers.example.com/about', hash: expect.any(String) as string }
      ],
      readLinks: [listingLink(LISTING.candidates[0] as ILinkCandidate)],
      rememberedURLs: [],
      gaps: []
    });

    const request = llm.generateBySchema.mock.calls[0]?.[0];

    expect(request).toMatchObject({ step: LLMStepEnum.LISTING, system: await readFile(PROMPT_URL, 'utf8'), schema: vacancyListingSchema });
    expect(request?.prompt).toMatch(/^<links>\nPage: https:\/\/careers\.example\.com\/jobs\nLinks:\n\[0\] text: Senior Backend Developer/);
    expect(request?.prompt.endsWith('\n</links>')).toBe(true);
  });

  it('costs no LLM call for a listing without links and keeps its gaps', async () => {
    await expect(
      subjectUnderTest.extract({ ...LISTING, pages: 1, candidates: [], gaps: [ListingGapEnum.PAGINATION] }, 'Northwind', NO_MEMORY, true)
    ).resolves.toEqual({
      pages: 1,
      links: 0,
      positions: [],
      reused: 0,
      ignoredURLs: [],
      notPostings: [],
      readLinks: [],
      rememberedURLs: [],
      gaps: [ListingGapEnum.PAGINATION]
    });
    expect(llm.generateBySchema).not.toHaveBeenCalled();
  });

  it('passes the gaps of the listing on with its positions', async () => {
    llm.generateBySchema.mockResolvedValue({ data: { positions: [listed()] }, model: 'm' });

    await expect(
      subjectUnderTest.extract({ ...LISTING, gaps: [ListingGapEnum.LINK_LIMIT, ListingGapEnum.SCROLL_LIMIT] }, 'Northwind', NO_MEMORY, true)
    ).resolves.toMatchObject({ links: 3, gaps: [ListingGapEnum.LINK_LIMIT, ListingGapEnum.SCROLL_LIMIT] });
  });

  it('keeps the company the page names for a posting', async () => {
    llm.generateBySchema.mockResolvedValue({ data: { positions: [listed({ company: ' Contoso ' })] }, model: 'm' });

    const { positions } = await subjectUnderTest.extract(LISTING, 'Job Board', NO_MEMORY, true);

    expect(positions[0]?.company).toBe('Contoso');
  });

  it('leaves out a position without a company when there is no company to take for it', async () => {
    llm.generateBySchema.mockResolvedValue({
      data: {
        positions: [listed({ link: 0 }), listed({ link: 1, title: 'QA Engineer', company: 'Contoso' }), listed({ link: 2, company: '  ' })]
      },
      model: 'm'
    });

    const { positions } = await subjectUnderTest.classify(LISTING.url, LISTING.candidates, undefined, false);

    expect(positions.map(position => [position.title, position.company])).toEqual([['QA Engineer', 'Contoso']]);
  });

  it('ignores a number the page does not have and a link named twice', async () => {
    llm.generateBySchema.mockResolvedValue({
      data: {
        positions: [listed({ link: 9 }), listed({ link: 1, title: 'QA Engineer' }), listed({ link: 1, title: 'QA Engineer again' })]
      },
      model: 'm'
    });

    const { positions } = await subjectUnderTest.extract(LISTING, 'Northwind', NO_MEMORY, true);

    expect(positions.map(position => position.title)).toEqual(['QA Engineer']);
  });

  it('clips fields a page planted too long', async () => {
    llm.generateBySchema.mockResolvedValue({
      data: { positions: [listed({ title: 't'.repeat(500), company: 'c'.repeat(500), city: 'k'.repeat(500) })] },
      model: 'm'
    });

    const [position] = (await subjectUnderTest.extract(LISTING, 'Northwind', NO_MEMORY, true)).positions;

    expect([position?.title.length, position?.company.length, position?.city?.length]).toEqual([200, 120, 80]);
  });

  it('passes an invalid answer of the LLM on', async () => {
    llm.generateBySchema.mockRejectedValue(new Error('LLM_OUTPUT_SCHEMA_INVALID: positions'));

    await expect(subjectUnderTest.extract(LISTING, 'Northwind', NO_MEMORY, true)).rejects.toThrow('LLM_OUTPUT_SCHEMA_INVALID');
  });

  describe('extract — readings of earlier scans', () => {
    const [JOB, QA_JOB, ABOUT] = LISTING.candidates as [ILinkCandidate, ILinkCandidate, ILinkCandidate];
    const READ_AT = new Date('2026-11-28T10:00:00Z');
    const STORED_JOB = {
      url: JOB.url,
      title: 'Senior Backend Developer',
      company: 'Northwind',
      country: 'IL',
      city: 'Haifa',
      workMode: WorkModeEnum.HYBRID,
      roleFamily: RoleFamilyEnum.BACKEND,
      level: SeniorityLevelEnum.SENIOR,
      listingReadAt: READ_AT
    };

    it('takes a vacancy read before from the database and numbers only the rest for the LLM', async () => {
      llm.generateBySchema.mockResolvedValue({ data: { positions: [listed({ link: 0, title: 'QA Engineer' })] }, model: 'm' });

      const result = await subjectUnderTest.extract(
        LISTING,
        'Northwind',
        { ...NO_MEMORY, vacancies: new Map([[JOB.url, STORED_JOB]]) },
        true
      );
      const prompt = llm.generateBySchema.mock.calls[0]?.[0].prompt ?? '';

      expect(prompt).not.toContain('Senior Backend Developer');
      expect(prompt).toContain('[0] text: QA Engineer');
      expect(prompt).toContain('[1] text: About');
      expect(result.reused).toBe(1);
      expect(result.positions.map(position => [position.url, position.title])).toEqual([
        [JOB.url, 'Senior Backend Developer'],
        [QA_JOB.url, 'QA Engineer']
      ]);
      expect(result.positions[0]?.listingReadAt).toBe(READ_AT);
      expect(result.notPostings).toEqual([listingLink(ABOUT)]);
    });

    it('leaves out a link known not to be a posting while its text stays the same, and reads a changed one', async () => {
      llm.generateBySchema.mockResolvedValue({ data: { positions: [listed()] }, model: 'm' });

      const result = await subjectUnderTest.extract(
        LISTING,
        'Northwind',
        {
          ...NO_MEMORY,
          notPostings: new Map([
            [ABOUT.url, listingLink(ABOUT).hash],
            [QA_JOB.url, listingLink({ ...QA_JOB, text: 'QA' }).hash]
          ])
        },
        true
      );
      const prompt = llm.generateBySchema.mock.calls[0]?.[0].prompt ?? '';

      expect(prompt).not.toContain('About');
      expect(prompt).toContain('QA Engineer');
      expect(result.ignoredURLs).toEqual([ABOUT.url]);
      expect(result.notPostings).toEqual([listingLink(QA_JOB)]);
    });

    it('costs no LLM call when every link is known', async () => {
      const result = await subjectUnderTest.extract(
        LISTING,
        'Northwind',
        {
          ...NO_MEMORY,
          vacancies: new Map([[JOB.url, STORED_JOB]]),
          notPostings: new Map([QA_JOB, ABOUT].map(link => [link.url, listingLink(link).hash]))
        },
        true
      );

      expect(llm.generateBySchema).not.toHaveBeenCalled();
      expect(result).toMatchObject({ links: 3, reused: 1, ignoredURLs: [QA_JOB.url, ABOUT.url], notPostings: [] });
    });

    it('stores no new link of an answer that named no posting, only the stale ones it confirms', async () => {
      llm.generateBySchema.mockResolvedValue({ data: { positions: [] }, model: 'm' });

      const result = await subjectUnderTest.extract(
        LISTING,
        'Northwind',
        {
          ...NO_MEMORY,
          staleNotPostings: new Map([
            [ABOUT.url, listingLink(ABOUT).hash],
            [QA_JOB.url, listingLink({ ...QA_JOB, context: 'Haifa' }).hash]
          ])
        },
        true
      );

      expect(llm.generateBySchema).toHaveBeenCalledTimes(1);
      expect(result.positions).toEqual([]);
      expect(result.notPostings).toEqual([listingLink(ABOUT)]);
    });

    it('stores every link of an answer that named no posting when the source has no open vacancy', async () => {
      llm.generateBySchema.mockResolvedValue({ data: { positions: [] }, model: 'm' });

      const result = await subjectUnderTest.extract(LISTING, 'Northwind', NO_MEMORY, false);

      expect(result.notPostings).toEqual(LISTING.candidates.map(listingLink));
    });

    it('takes a duplicate read before from its reading while its link is the same, and reads it again once changed', async () => {
      const duplicate = { ...STORED_JOB, company: 'Contoso' };
      const memory = { ...NO_MEMORY, duplicates: new Map([[JOB.url, { hash: listingLink(JOB).hash, position: duplicate }]]) };

      llm.generateBySchema.mockResolvedValue({ data: { positions: [listed({ title: 'QA Engineer' })] }, model: 'm' });

      const result = await subjectUnderTest.extract(LISTING, 'Northwind', memory, true);
      const prompt = llm.generateBySchema.mock.calls[0]?.[0].prompt ?? '';

      expect(prompt).not.toContain('Senior Backend Developer');
      expect(result).toMatchObject({ reused: 1, rememberedURLs: [JOB.url], readLinks: [listingLink(QA_JOB)] });
      expect(result.positions[0]).toBe(duplicate);

      const changed = { ...LISTING, candidates: [{ ...JOB, context: 'Tel Aviv' }] };

      llm.generateBySchema.mockClear();
      await subjectUnderTest.extract(changed, 'Northwind', memory, true);

      expect(llm.generateBySchema).toHaveBeenCalledTimes(1);
    });

    it('stores the links of every batch once one batch of the call named a posting', async () => {
      llm.generateBySchema
        .mockResolvedValueOnce({ data: { positions: [listed()] }, model: 'm' })
        .mockResolvedValueOnce({ data: { positions: [] }, model: 'm' });
      const batched = new ListingExtractionService(llm, createConfigMock({ LISTING_BATCH_SIZE: 2 }));

      const result = await batched.extract(LISTING, 'Northwind', NO_MEMORY, true);

      expect(llm.generateBySchema).toHaveBeenCalledTimes(2);
      expect(result.notPostings).toEqual([listingLink(QA_JOB), listingLink(ABOUT)]);
    });
  });

  it('keeps the bytes of the prompt (golden snapshot)', async () => {
    expect(await readFile(PROMPT_URL, 'utf8')).toMatchSnapshot();
  });
});
