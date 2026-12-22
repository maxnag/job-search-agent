import { describe, expect, it } from 'vitest';

import { RoleFamilyEnum, WorkModeEnum } from '@job-agent/shared';

import type { IATSPlace, IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';
import type { IProfilePreferencesEntry } from '../interfaces/profile-preferences-entry.interface.js';
import { placePosition } from './position-place.helper.js';

const PARIS: IATSPlace = { country: 'FR', city: 'Paris' };

const HAIFA: IATSPlace = { country: 'IL', city: 'Haifa' };

const KYIV: IATSPlace = { country: 'UA', city: 'Kyiv' };

/**
 * A profile searching one country
 *
 * @param {string} country
 * @param {WorkModeEnum[]} workModes
 * @param {string[]} excludedCities
 *
 * @returns {IProfilePreferencesEntry}
 */
function profile(country: string, workModes: WorkModeEnum[], excludedCities: string[] = []): IProfilePreferencesEntry {
  return {
    name: 'developer',
    preferences: {
      role_families: [RoleFamilyEnum.BACKEND],
      places: [{ country, work_modes: workModes, excluded_cities: excludedCities }],
      excluded_companies: []
    }
  };
}

/**
 * A remote position; its own place is the first of the places it is open in
 *
 * @param {readonly IATSPlace[]} [places]
 *
 * @returns {IATSPosition}
 */
function position(places?: readonly IATSPlace[]): IATSPosition {
  return {
    externalId: 'A1B2C3',
    url: 'https://apply.workable.com/fabrikam/j/A1B2C3/',
    title: 'Backend Developer',
    country: places?.[0]?.country ?? null,
    city: places?.[0]?.city ?? null,
    ...(places ? { places } : {}),
    workMode: WorkModeEnum.REMOTE,
    location: 'Paris, France; Haifa, Israel; Kyiv, Ukraine',
    department: null
  };
}

const REMOTE_UA = profile('UA', [WorkModeEnum.REMOTE]);

describe('placePosition', () => {
  it('puts the position in the place a profile searches in, even the last one, and keeps the whole location', () => {
    const placed = placePosition(position([PARIS, HAIFA, KYIV]), [REMOTE_UA]);

    expect(placed).toEqual(expect.objectContaining({ ...KYIV, location: 'Paris, France; Haifa, Israel; Kyiv, Ukraine' }));
    expect(placed).not.toHaveProperty('places');
  });

  it('takes the first of the places several profiles search in', () => {
    const placed = placePosition(position([PARIS, HAIFA, KYIV]), [REMOTE_UA, profile('IL', [WorkModeEnum.REMOTE])]);

    expect(placed).toEqual(expect.objectContaining(HAIFA));
  });

  it('skips a country searched in another work mode', () => {
    const placed = placePosition(position([HAIFA, KYIV]), [profile('IL', [WorkModeEnum.HYBRID]), REMOTE_UA]);

    expect(placed.country).toBe('UA');
  });

  it('skips a place whose city is excluded', () => {
    const placed = placePosition(position([HAIFA, KYIV]), [profile('IL', [WorkModeEnum.REMOTE], ['Haifa']), REMOTE_UA]);

    expect(placed).toEqual(expect.objectContaining(KYIV));
  });

  it('drops the city when the position is open in several of the country', () => {
    const placed = placePosition(position([PARIS, KYIV, { country: 'UA', city: 'Lviv' }]), [REMOTE_UA]);

    expect(placed).toEqual(expect.objectContaining({ country: 'UA', city: null }));
  });

  it('stays in the first place when no profile searches in any', () => {
    expect(placePosition(position([PARIS, HAIFA]), [REMOTE_UA])).toEqual(expect.objectContaining(PARIS));
  });

  it('does not choose a place of unknown country over a searched one', () => {
    expect(placePosition(position([{ country: null, city: 'Remote' }, KYIV]), [REMOTE_UA])).toEqual(expect.objectContaining(KYIV));
  });

  it.each([
    ['of one place', position([PARIS])],
    ['of a system that gives no places', position()]
  ])('returns a position %s as it is', (_case, item) => {
    expect(placePosition(item, [REMOTE_UA])).toBe(item);
  });
});
