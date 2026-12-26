import { describe, expect, it } from 'vitest';

import { RoleFamilyEnum } from '@job-agent/shared';

import type { IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';
import type { IProfilePreferencesEntry } from '../../search/interfaces/profile-preferences-entry.interface.js';
import { positionHash, preferencesHash } from './position-hash.helper.js';

const POSITION: IATSPosition = {
  externalId: '1',
  url: 'https://job-boards.greenhouse.io/northwind/jobs/1',
  title: 'Backend Engineer',
  country: 'IL',
  city: null,
  workMode: null,
  location: 'Haifa',
  department: null
};

const PROFILE: IProfilePreferencesEntry = {
  name: 'developer',
  preferences: { role_families: [RoleFamilyEnum.BACKEND], places: [], excluded_companies: [] }
};

describe('positionHash', () => {
  it('is the same for the same position', () => {
    expect(positionHash({ ...POSITION })).toBe(positionHash(POSITION));
  });

  it.each([{ url: 'https://job-boards.greenhouse.io/northwind/jobs/2' }, { title: 'Backend Lead' }, { location: 'Tel Aviv' }])(
    'differs once the position changes: %o',
    changes => {
      expect(positionHash({ ...POSITION, ...changes })).not.toBe(positionHash(POSITION));
    }
  );
});

describe('preferencesHash', () => {
  it('differs once a profile searches other roles', () => {
    const changed = { ...PROFILE, preferences: { ...PROFILE.preferences, role_families: [RoleFamilyEnum.DEVOPS] } };

    expect(preferencesHash([{ ...PROFILE }])).toBe(preferencesHash([PROFILE]));
    expect(preferencesHash([changed])).not.toBe(preferencesHash([PROFILE]));
  });
});
