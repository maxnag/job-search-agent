import { RoleFamilyEnum, WorkModeEnum } from '@job-agent/shared';

import { ATS_ADDRESSES } from '../../ats/helpers/a-t-s-board.helper.js';
import type { IProfilePreferencesEntry } from '../../search/interfaces/profile-preferences-entry.interface.js';
import type { IDiscoveryStep } from '../interfaces/discovery-step.interface.js';

/**
 * Pages of the boards a query searches, one per applicant tracking system the discovery searches
 *
 * @type {readonly string[]}
 */
export const ATS_BOARD_SITES: readonly string[] = ATS_ADDRESSES.flatMap(addresses => addresses.searchSite ?? []);

/**
 * Pages of results read per query: the later ones mostly repeat the boards of the first two
 *
 * @type {number}
 */
const PAGES_PER_QUERY = 2;

/**
 * Words a board title of a role family is found by; null for the families a search would not find well
 *
 * @type {Readonly<Record<RoleFamilyEnum, string | null>>}
 */
const ROLE_WORDS: Readonly<Record<RoleFamilyEnum, string | null>> = {
  [RoleFamilyEnum.FULL_STACK]: 'full stack',
  [RoleFamilyEnum.BACKEND]: 'backend',
  [RoleFamilyEnum.FRONTEND]: 'frontend',
  [RoleFamilyEnum.SOFTWARE_ENGINEER]: 'software engineer',
  [RoleFamilyEnum.AI_ENGINEER]: 'AI engineer',
  [RoleFamilyEnum.TEAM_LEAD]: 'team lead',
  [RoleFamilyEnum.ARCHITECT]: 'architect',
  [RoleFamilyEnum.ENGINEERING_MANAGER]: 'engineering manager',
  [RoleFamilyEnum.DEVOPS]: 'devops',
  [RoleFamilyEnum.QA]: 'QA',
  [RoleFamilyEnum.DATA]: 'data engineer',
  [RoleFamilyEnum.MOBILE]: 'mobile',
  [RoleFamilyEnum.OTHER]: null
};

/**
 * English country names by ISO 3166-1 alpha-2 code
 *
 * @type {Intl.DisplayNames}
 */
const COUNTRY_NAMES = new Intl.DisplayNames(['en'], { type: 'region' });

/**
 * A place a query searches: the country name and whether only remote work is wanted there
 */
interface IQueryPlace {
  /**
   * Country name in English
   *
   * @var {string}
   */
  readonly country: string;

  /**
   * True when every profile wants only remote work in the country
   *
   * @var {boolean}
   */
  readonly remoteOnly: boolean;
}

/**
 * Web searches that find boards with positions the profiles want: every board site × every country of the profiles
 * (`remote` added where only remote work is wanted) × every searched role family, the first pages of all before the
 * second ones. The sites and the countries alternate, so a run that takes a part of the list reaches each of them
 *
 * @param {readonly IProfilePreferencesEntry[]} profiles
 *
 * @returns {IDiscoveryStep[]}
 */
export function buildDiscoverySteps(profiles: readonly IProfilePreferencesEntry[]): IDiscoveryStep[] {
  const roles = [...new Set(profiles.flatMap(profile => profile.preferences.role_families))]
    .map(family => ROLE_WORDS[family])
    .filter(words => words !== null);
  const places = queryPlaces(profiles);
  const queries = roles.flatMap(role =>
    places.flatMap(place => ATS_BOARD_SITES.map(site => `site:${site} ${place.country}${place.remoteOnly ? ' remote' : ''} "${role}"`))
  );

  return Array.from({ length: PAGES_PER_QUERY }, (_value, page) => queries.map(query => ({ query, page }))).flat();
}

/**
 * The next `count` steps from a position, going round the end of the list; never a step twice
 *
 * @param {readonly IDiscoveryStep[]} steps
 * @param {number} position
 * @param {number} count
 *
 * @returns {IDiscoveryStep[]}
 */
export function nextSteps(steps: readonly IDiscoveryStep[], position: number, count: number): IDiscoveryStep[] {
  const start = steps.length > 0 ? position % steps.length : 0;

  return [...steps.slice(start), ...steps.slice(0, start)].slice(0, count);
}

/**
 * Countries of the profiles, each with its remote-only mark
 *
 * @param {readonly IProfilePreferencesEntry[]} profiles
 *
 * @returns {IQueryPlace[]}
 */
function queryPlaces(profiles: readonly IProfilePreferencesEntry[]): IQueryPlace[] {
  const modes = new Map<string, Set<WorkModeEnum>>();

  for (const place of profiles.flatMap(profile => profile.preferences.places)) {
    const known = modes.get(place.country) ?? new Set<WorkModeEnum>();

    place.work_modes.forEach(mode => known.add(mode));
    modes.set(place.country, known);
  }

  return [...modes].flatMap(([code, workModes]) => {
    const country = countryName(code);

    if (!country || country === code) {
      return [];
    }

    return [{ country, remoteOnly: workModes.size === 1 && workModes.has(WorkModeEnum.REMOTE) }];
  });
}

/**
 * English name of a country code, `undefined` when the code names no region
 *
 * @param {string} code
 *
 * @returns {string | undefined}
 */
function countryName(code: string): string | undefined {
  try {
    return COUNTRY_NAMES.of(code);
  } catch {
    return undefined;
  }
}
