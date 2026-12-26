import { createHash } from 'node:crypto';

import type { IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';
import type { IProfilePreferencesEntry } from '../../search/interfaces/profile-preferences-entry.interface.js';

/**
 * Fingerprint of what the LLM is asked about a position: another title or place is another fingerprint
 *
 * @param {IATSPosition} position
 *
 * @returns {string}
 */
export function positionHash(position: IATSPosition): string {
  return sha256([position.url, position.title, position.location, position.country, position.city, position.workMode, position.department]);
}

/**
 * Fingerprint of the preferences of every profile: once it changes, a position judged before may fit
 *
 * @param {readonly IProfilePreferencesEntry[]} profiles
 *
 * @returns {string}
 */
export function preferencesHash(profiles: readonly IProfilePreferencesEntry[]): string {
  return sha256(profiles);
}

/**
 * SHA-256 of a value written as JSON
 *
 * @param {unknown} value
 *
 * @returns {string}
 */
function sha256(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
