import { describe, expect, it } from 'vitest';

import { RoleFamilyEnum, WorkModeEnum } from '@job-agent/shared';

import type { IProfilePreferencesEntry } from '../../search/interfaces/profile-preferences-entry.interface.js';
import type { IDiscoveryStep } from '../interfaces/discovery-step.interface.js';
import { buildDiscoverySteps, nextSteps } from './discovery-query.helper.js';

/**
 * A profile with roles and places
 *
 * @param {RoleFamilyEnum[]} roleFamilies
 * @param {{ country: string; work_modes: WorkModeEnum[] }[]} places
 *
 * @returns {IProfilePreferencesEntry}
 */
function profile(roleFamilies: RoleFamilyEnum[], places: { country: string; work_modes: WorkModeEnum[] }[]): IProfilePreferencesEntry {
  return {
    name: 'developer',
    preferences: {
      role_families: roleFamilies,
      places: places.map(place => ({ ...place, excluded_cities: [] })),
      excluded_companies: []
    }
  };
}

/**
 * The queries of the first pages
 *
 * @param {readonly IProfilePreferencesEntry[]} profiles
 *
 * @returns {string[]}
 */
function firstPages(profiles: readonly IProfilePreferencesEntry[]): string[] {
  return buildDiscoverySteps(profiles)
    .filter(step => step.page === 0)
    .map(step => step.query);
}

describe('buildDiscoverySteps', () => {
  it('asks each board site for each place and role, every first page before the second ones', () => {
    const queries = [
      'site:comeet.com/jobs Israel "backend"',
      'site:greenhouse.io Israel "backend"',
      'site:lever.co Israel "backend"',
      'site:apply.workable.com Israel "backend"'
    ];

    expect(buildDiscoverySteps([profile([RoleFamilyEnum.BACKEND], [{ country: 'IL', work_modes: [WorkModeEnum.HYBRID] }])])).toEqual([
      ...queries.map(query => ({ query, page: 0 })),
      ...queries.map(query => ({ query, page: 1 }))
    ]);
  });

  it('goes through the countries of a role before the next role', () => {
    const queries = firstPages([
      profile(
        [RoleFamilyEnum.BACKEND, RoleFamilyEnum.FRONTEND],
        [
          { country: 'IL', work_modes: [WorkModeEnum.HYBRID] },
          { country: 'UA', work_modes: [WorkModeEnum.REMOTE] }
        ]
      )
    ]);

    expect(queries).toHaveLength(16);
    expect([queries[0], queries[4], queries[8]]).toEqual([
      'site:comeet.com/jobs Israel "backend"',
      'site:comeet.com/jobs Ukraine remote "backend"',
      'site:comeet.com/jobs Israel "frontend"'
    ]);
  });

  it('merges the work modes of one country across profiles', () => {
    const queries = firstPages([
      profile([RoleFamilyEnum.BACKEND], [{ country: 'UA', work_modes: [WorkModeEnum.REMOTE] }]),
      profile([RoleFamilyEnum.BACKEND], [{ country: 'UA', work_modes: [WorkModeEnum.HYBRID] }])
    ]);

    expect(queries).toHaveLength(4);
    expect(queries.every(query => !query.includes('remote'))).toBe(true);
  });

  it('asks for each role once even when several profiles search it', () => {
    const queries = firstPages([
      profile([RoleFamilyEnum.BACKEND, RoleFamilyEnum.FULL_STACK], [{ country: 'IL', work_modes: [WorkModeEnum.ONSITE] }]),
      profile([RoleFamilyEnum.BACKEND], [])
    ]);

    expect(queries.filter(query => query.includes('"backend"'))).toHaveLength(4);
    expect(queries).toHaveLength(8);
  });

  it('skips the role "other", which has no search words, and a country code with no English name', () => {
    expect(buildDiscoverySteps([profile([RoleFamilyEnum.OTHER], [{ country: 'IL', work_modes: [WorkModeEnum.HYBRID] }])])).toEqual([]);
    expect(buildDiscoverySteps([profile([RoleFamilyEnum.BACKEND], [{ country: 'QX', work_modes: [WorkModeEnum.HYBRID] }])])).toEqual([]);
  });

  it('gives no steps without profiles', () => {
    expect(buildDiscoverySteps([])).toEqual([]);
  });
});

describe('nextSteps', () => {
  const steps: IDiscoveryStep[] = ['a', 'b', 'c', 'd', 'e'].map(query => ({ query, page: 0 }));

  it.each([
    { position: 0, count: 2, taken: 'ab' },
    { position: 3, count: 4, taken: 'deab' },
    { position: 12, count: 1, taken: 'c' },
    { position: 2, count: 50, taken: 'cdeab' }
  ])('takes $count from $position: $taken', ({ position, count, taken }) => {
    expect(
      nextSteps(steps, position, count)
        .map(step => step.query)
        .join('')
    ).toBe(taken);
  });

  it('takes nothing from an empty list', () => {
    expect(nextSteps([], 3, 10)).toEqual([]);
  });
});
