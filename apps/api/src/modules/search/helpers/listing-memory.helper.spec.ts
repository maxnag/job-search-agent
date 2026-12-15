import { describe, expect, it } from 'vitest';

import { RoleFamilyEnum, SeniorityLevelEnum, WorkModeEnum } from '@job-agent/shared';

import type { IListedVacancy } from '../../vacancies/interfaces/listed-vacancy.interface.js';
import type { ILinkCandidate } from '../interfaces/link-candidate.interface.js';
import type { IListedPosition } from '../interfaces/listed-position.interface.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import { askedLinks, listingLink, listingReading, rememberedDuplicate, splitByMemory, storedPosition } from './listing-memory.helper.js';

const ABOUT: ILinkCandidate = { url: 'https://careers.example.com/about', text: 'About us', context: 'Company' };

const BLOG: ILinkCandidate = { url: 'https://careers.example.com/blog', text: 'Blog', context: '' };

const JOB: ILinkCandidate = { url: 'https://careers.example.com/jobs/7', text: 'Backend Developer', context: 'Haifa' };

const DUPLICATE: IListedPosition = {
  url: JOB.url,
  title: 'Backend Developer',
  company: 'Northwind',
  country: 'IL',
  city: 'Haifa',
  workMode: WorkModeEnum.HYBRID,
  roleFamily: RoleFamilyEnum.BACKEND,
  level: SeniorityLevelEnum.SENIOR,
  listingReadAt: new Date('2026-12-01T10:00:00Z')
};

/**
 * A memory with only the given parts
 *
 * @param {Partial<IListingMemory>} parts
 *
 * @returns {IListingMemory}
 */
function memoryOf(parts: Partial<IListingMemory>): IListingMemory {
  return {
    vacancies: new Map(),
    notPostings: new Map(),
    staleNotPostings: new Map(),
    duplicates: new Map(),
    storedHashes: new Map(),
    ...parts
  };
}

describe('listing memory helper', () => {
  describe('listingLink', () => {
    it('keeps the URL and hashes the text with the text around it as a hex sha256', () => {
      const link = listingLink(ABOUT);

      expect(link.url).toBe(ABOUT.url);
      expect(link.hash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('gives the same hash for the same text and context, whatever the URL', () => {
      expect(listingLink({ ...ABOUT, url: 'https://careers.example.com/other' }).hash).toBe(listingLink(ABOUT).hash);
    });

    it('gives another hash when the text or the context changes', () => {
      const { hash } = listingLink(ABOUT);

      expect(listingLink({ ...ABOUT, text: 'About Northwind' }).hash).not.toBe(hash);
      expect(listingLink({ ...ABOUT, context: 'Company · Haifa' }).hash).not.toBe(hash);
    });

    it('tells the text from the context — moving words between them changes the hash', () => {
      expect(listingLink({ ...ABOUT, text: 'About', context: 'us Company' }).hash).not.toBe(listingLink(ABOUT).hash);
    });
  });

  describe('splitByMemory', () => {
    it('leaves out a stored link with the same hash and keeps the rest in their order', () => {
      const memory = memoryOf({ notPostings: new Map([[ABOUT.url, listingLink(ABOUT).hash]]) });
      const job: ILinkCandidate = { url: 'https://careers.example.com/jobs/1', text: 'Backend Developer', context: '' };

      expect(splitByMemory([BLOG, ABOUT, job], memory)).toEqual({ ignored: [listingLink(ABOUT)], remembered: [], rest: [BLOG, job] });
    });

    it('gives the LLM a stored link whose text changed', () => {
      const memory = memoryOf({ notPostings: new Map([[ABOUT.url, listingLink(ABOUT).hash]]) });
      const changed = { ...ABOUT, text: 'Senior Backend Developer' };

      expect(splitByMemory([changed], memory)).toEqual({ ignored: [], remembered: [], rest: [changed] });
    });

    it('takes a duplicate with the same hash from its reading, and gives the LLM one whose text changed', () => {
      const memory = memoryOf({ duplicates: new Map([[JOB.url, { hash: listingLink(JOB).hash, position: DUPLICATE }]]) });
      const changed = { ...JOB, context: 'Tel Aviv' };

      expect(splitByMemory([JOB], memory)).toEqual({ ignored: [], remembered: [DUPLICATE], rest: [] });
      expect(splitByMemory([changed], memory)).toEqual({ ignored: [], remembered: [], rest: [changed] });
    });

    it('leaves out nothing without stored links, and has nothing to split without links', () => {
      expect(splitByMemory([ABOUT], memoryOf({}))).toEqual({ ignored: [], remembered: [], rest: [ABOUT] });
      expect(splitByMemory([], memoryOf({ notPostings: new Map([[ABOUT.url, listingLink(ABOUT).hash]]) }))).toEqual({
        ignored: [],
        remembered: [],
        rest: []
      });
    });
  });

  describe('rememberedDuplicate', () => {
    it('gives the stored position only while the hash of the link is the same', () => {
      const duplicates = new Map([[JOB.url, { hash: listingLink(JOB).hash, position: DUPLICATE }]]);

      expect(rememberedDuplicate(listingLink(JOB), duplicates)).toBe(DUPLICATE);
      expect(rememberedDuplicate(listingLink({ ...JOB, text: 'Frontend Developer' }), duplicates)).toBeUndefined();
      expect(rememberedDuplicate(listingLink(ABOUT), duplicates)).toBeUndefined();
    });
  });

  describe('askedLinks', () => {
    it('counts the links the memory does not have and the ones it has with another hash', () => {
      const stored = new Map([
        [ABOUT.url, listingLink(ABOUT).hash],
        [BLOG.url, 'another hash']
      ]);

      expect(askedLinks([listingLink(ABOUT), listingLink(BLOG), listingLink(JOB)], stored)).toEqual({ askedNew: 1, askedChanged: 1 });
      expect(askedLinks([], stored)).toEqual({ askedNew: 0, askedChanged: 0 });
    });
  });

  describe('listingReading', () => {
    it('keeps what the LLM read of a position, without its URL, id and time', () => {
      expect(listingReading({ ...DUPLICATE, externalId: '42' })).toEqual({
        title: 'Backend Developer',
        company: 'Northwind',
        country: 'IL',
        city: 'Haifa',
        workMode: WorkModeEnum.HYBRID,
        roleFamily: RoleFamilyEnum.BACKEND,
        level: SeniorityLevelEnum.SENIOR
      });
    });
  });

  describe('storedPosition', () => {
    it('turns a vacancy read before into a position with its reading and the time of it', () => {
      const listingReadAt = new Date('2026-11-28T10:00:00Z');
      const vacancy: IListedVacancy = {
        url: 'https://careers.example.com/jobs/1',
        title: 'Backend Developer',
        company: 'Northwind',
        country: 'IL',
        city: 'Haifa',
        workMode: WorkModeEnum.HYBRID,
        roleFamily: RoleFamilyEnum.BACKEND,
        level: SeniorityLevelEnum.SENIOR,
        listingReadAt
      };

      expect(storedPosition(vacancy)).toEqual({ ...vacancy });
    });
  });
});
