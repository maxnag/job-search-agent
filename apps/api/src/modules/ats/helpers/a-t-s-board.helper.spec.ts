import { describe, expect, it } from 'vitest';

import { ATSKindEnum, ATSRegionEnum } from '@job-agent/shared';

import { ATS_ADDRESSES, atsAddresses, boardIdentity, boardURL, parseATSBoard } from './a-t-s-board.helper.js';

describe('parseATSBoard', () => {
  it.each([
    ['https://job-boards.greenhouse.io/northwind', 'northwind'],
    ['https://job-boards.greenhouse.io/Northwind/jobs/4012345', 'northwind'],
    ['https://boards.greenhouse.io/northwind?gh_src=feed', 'northwind'],
    ['https://job-boards.greenhouse.io/embed/job_board?for=northwind', 'northwind']
  ])('reads the Greenhouse board of %s', (url, board) => {
    expect(parseATSBoard(url)).toEqual({ kind: ATSKindEnum.GREENHOUSE, board, region: 'main' });
  });

  it.each([
    'https://job-boards.eu.greenhouse.io/northwind/jobs/4012345',
    'https://boards.eu.greenhouse.io/northwind',
    'https://job-boards.us.greenhouse.io/northwind',
    'https://boards.us.greenhouse.io/northwind'
  ])('reads the Greenhouse board of the mirror %s as one of the main region', url => {
    expect(parseATSBoard(url)).toEqual({ kind: ATSKindEnum.GREENHOUSE, board: 'northwind', region: 'main' });
  });

  it.each([
    'https://job-boards.greenhouse.io/',
    'https://job-boards.greenhouse.io/v1/boards',
    'https://job-boards.greenhouse.io/embed/job_board'
  ])('finds no board in the Greenhouse page %s', url => {
    expect(parseATSBoard(url)).toBeUndefined();
  });

  it('reads the Lever board and keeps its case', () => {
    expect(parseATSBoard('https://jobs.lever.co/Contoso/1c2d3e4f-0000-4000-8000-000000000001')).toEqual({
      kind: ATSKindEnum.LEVER,
      board: 'Contoso',
      region: 'main'
    });
  });

  it('reads a Lever board on the EU host as a board of the EU region', () => {
    expect(parseATSBoard('https://JOBS.EU.LEVER.CO/Contoso')).toEqual({
      kind: ATSKindEnum.LEVER,
      board: 'Contoso',
      region: 'eu'
    });
  });

  it.each([
    ['https://www.comeet.com/jobs/fabrikam/a1.00b', 'fabrikam/A1.00B'],
    ['https://comeet.co/jobs/fabrikam/A1.00B/backend-engineer/C2.D41', 'fabrikam/A1.00B']
  ])('reads the Comeet board of %s with the uid in upper case', (url, board) => {
    expect(parseATSBoard(url)).toEqual({ kind: ATSKindEnum.COMEET, board, region: 'main' });
  });

  it.each([
    'https://www.comeet.com/careers/fabrikam/A1.00B',
    'https://www.comeet.com/jobs/fabrikam',
    'https://www.comeet.com/jobs/fabrikam/not-a-uid'
  ])('finds no board in the Comeet link %s', url => {
    expect(parseATSBoard(url)).toBeUndefined();
  });

  it.each(['https://apply.workable.com/fabrikam', 'https://apply.workable.com/fabrikam/', 'https://apply.workable.com/fabrikam/j/A1B2C3/'])(
    'reads the Workable board of %s',
    url => {
      expect(parseATSBoard(url)).toEqual({ kind: ATSKindEnum.WORKABLE, board: 'fabrikam', region: 'main' });
    }
  );

  it.each([
    'https://apply.workable.com/',
    'https://apply.workable.com/j/A1B2C3',
    'https://apply.workable.com/api/v1/widget/accounts/fabrikam'
  ])('finds no board in the Workable link %s', url => {
    expect(parseATSBoard(url)).toBeUndefined();
  });

  it.each([
    'file:///job-boards.greenhouse.io/northwind',
    'https://careers.northwind.example/jobs',
    'not a link',
    'https://jobs.lever.co/-bad',
    'https://jobs.us.lever.co/Contoso',
    'https://job-boards.au.greenhouse.io/northwind',
    `https://jobs.lever.co/${'a'.repeat(101)}`
  ])('finds no board in %s', url => {
    expect(parseATSBoard(url)).toBeUndefined();
  });
});

describe('boardIdentity', () => {
  it('tells a Comeet board by its company uid only', () => {
    const first = boardIdentity({ kind: ATSKindEnum.COMEET, board: 'fabrikam/A1.00B', region: ATSRegionEnum.MAIN });
    const second = boardIdentity({ kind: ATSKindEnum.COMEET, board: 'fabrikam-labs/a1.00b', region: ATSRegionEnum.MAIN });

    expect(first).toBe('comeet:main:A1.00B');
    expect(second).toBe(first);
  });

  it('tells other boards by kind, region and name', () => {
    expect(boardIdentity({ kind: ATSKindEnum.LEVER, board: 'Contoso', region: ATSRegionEnum.MAIN })).toBe('lever:main:Contoso');
  });

  it('tells apart the boards of one name in two regions', () => {
    const main = boardIdentity({ kind: ATSKindEnum.LEVER, board: 'Contoso', region: ATSRegionEnum.MAIN });
    const eu = boardIdentity({ kind: ATSKindEnum.LEVER, board: 'Contoso', region: ATSRegionEnum.EU });

    expect(eu).toBe('lever:eu:Contoso');
    expect(eu).not.toBe(main);
  });

  it('tells a Greenhouse board on a mirror host as the same board', () => {
    const mirror = parseATSBoard('https://job-boards.eu.greenhouse.io/northwind');
    const main = parseATSBoard('https://job-boards.greenhouse.io/northwind');

    expect(mirror && boardIdentity(mirror)).toBe(main && boardIdentity(main));
  });
});

describe('boardURL', () => {
  it.each([
    [ATSKindEnum.GREENHOUSE, 'northwind', 'https://job-boards.greenhouse.io/northwind'],
    [ATSKindEnum.LEVER, 'Contoso', 'https://jobs.lever.co/Contoso'],
    [ATSKindEnum.COMEET, 'fabrikam/A1.00B', 'https://www.comeet.com/jobs/fabrikam/A1.00B'],
    [ATSKindEnum.WORKABLE, 'fabrikam', 'https://apply.workable.com/fabrikam']
  ])('gives the canonical %s link', (kind, board, url) => {
    expect(boardURL({ kind, board, region: ATSRegionEnum.MAIN })).toBe(url);
  });

  it('gives the link of a Lever board on the host of its region', () => {
    expect(boardURL({ kind: ATSKindEnum.LEVER, board: 'Contoso', region: ATSRegionEnum.EU })).toBe('https://jobs.eu.lever.co/Contoso');
  });

  it.each([
    { kind: ATSKindEnum.COMEET, board: 'fabrikam/A1.00B', region: ATSRegionEnum.MAIN },
    { kind: ATSKindEnum.LEVER, board: 'Contoso', region: ATSRegionEnum.EU },
    { kind: ATSKindEnum.WORKABLE, board: 'fabrikam', region: ATSRegionEnum.MAIN }
  ])('leads back to the same board $kind $region', board => {
    expect(parseATSBoard(boardURL(board))).toEqual(board);
  });
});

describe('atsAddresses', () => {
  it('has the addresses of every supported system, once each', () => {
    expect(new Set(ATS_ADDRESSES.map(addresses => addresses.kind))).toEqual(new Set(Object.values(ATSKindEnum)));
    expect(ATS_ADDRESSES).toHaveLength(Object.values(ATSKindEnum).length);
  });

  it('finds the addresses of a system', () => {
    expect(atsAddresses(ATSKindEnum.LEVER).kind).toBe('lever');
  });

  it.each([
    [ATSKindEnum.GREENHOUSE, 'greenhouse.io'],
    [ATSKindEnum.LEVER, 'lever.co'],
    [ATSKindEnum.COMEET, 'comeet.com/jobs']
  ])('narrows the web search for %s to the site of every region', (kind, site) => {
    expect(atsAddresses(kind).searchSite).toBe(site);
  });

  it('has no site to search for Workable — the discovery does not look for its boards', () => {
    expect(atsAddresses(ATSKindEnum.WORKABLE).searchSite).toBeUndefined();
  });

  it('refuses a system with no addresses', () => {
    expect(() => atsAddresses('workday' as ATSKindEnum)).toThrow('ATS_KIND_UNSUPPORTED: "workday" has no addresses');
  });
});
