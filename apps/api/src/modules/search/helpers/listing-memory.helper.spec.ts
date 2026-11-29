import { describe, expect, it } from 'vitest';

import { RoleFamilyEnum, SeniorityLevelEnum, WorkModeEnum } from '@job-agent/shared';

import type { IListedVacancy } from '../../vacancies/interfaces/listed-vacancy.interface.js';
import type { ILinkCandidate } from '../interfaces/link-candidate.interface.js';
import { listingLink, storedPosition, withoutKnownNotPostings } from './listing-memory.helper.js';

const ABOUT: ILinkCandidate = { url: 'https://careers.example.com/about', text: 'About us', context: 'Company' };

const BLOG: ILinkCandidate = { url: 'https://careers.example.com/blog', text: 'Blog', context: '' };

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

  describe('withoutKnownNotPostings', () => {
    it('leaves out a stored link with the same hash and keeps the rest in their order', () => {
      const known = new Map([[ABOUT.url, listingLink(ABOUT).hash]]);
      const job: ILinkCandidate = { url: 'https://careers.example.com/jobs/1', text: 'Backend Developer', context: '' };

      expect(withoutKnownNotPostings([BLOG, ABOUT, job], known)).toEqual({ ignored: [listingLink(ABOUT)], rest: [BLOG, job] });
    });

    it('gives the LLM a stored link whose text changed', () => {
      const known = new Map([[ABOUT.url, listingLink(ABOUT).hash]]);
      const changed = { ...ABOUT, text: 'Senior Backend Developer' };

      expect(withoutKnownNotPostings([changed], known)).toEqual({ ignored: [], rest: [changed] });
    });

    it('leaves out nothing without stored links, and has nothing to split without links', () => {
      expect(withoutKnownNotPostings([ABOUT], new Map())).toEqual({ ignored: [], rest: [ABOUT] });
      expect(withoutKnownNotPostings([], new Map([[ABOUT.url, listingLink(ABOUT).hash]]))).toEqual({ ignored: [], rest: [] });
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
