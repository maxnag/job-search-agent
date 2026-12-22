import type { IATSPlace, IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';
import { placeRule } from '../../matching/helpers/rules/place.rule.js';
import type { IProfilePreferencesEntry } from '../interfaces/profile-preferences-entry.interface.js';

/**
 * A position open in several places, put in the one a profile searches in: the first place of a known country the
 * place rule of some profile accepts, else the first of all. The city stays only when it is the one place of its
 * country. A position of one place is returned as it is
 *
 * @param {IATSPosition} position
 * @param {readonly IProfilePreferencesEntry[]} profiles
 *
 * @returns {IATSPosition}
 */
export function placePosition(position: IATSPosition, profiles: readonly IProfilePreferencesEntry[]): IATSPosition {
  const { places = [], ...rest } = position;

  if (places.length < 2) {
    return position;
  }

  const chosen = places.find(place => place.country !== null && isSearched(rest, place, profiles)) ?? places[0];
  const country = chosen?.country ?? null;
  const isOnlyPlace = places.filter(place => place.country === country).length === 1;

  return { ...rest, country, city: isOnlyPlace ? (chosen?.city ?? null) : null };
}

/**
 * True when some profile searches in the place, with the work mode of the position
 *
 * @param {IATSPosition} position
 * @param {IATSPlace} place
 * @param {readonly IProfilePreferencesEntry[]} profiles
 *
 * @returns {boolean}
 */
function isSearched(position: IATSPosition, place: IATSPlace, profiles: readonly IProfilePreferencesEntry[]): boolean {
  const facts = { company: '', roleFamily: null, level: null, country: place.country, city: place.city, workMode: position.workMode };

  return profiles.some(profile => placeRule(facts, profile.preferences) === undefined);
}
