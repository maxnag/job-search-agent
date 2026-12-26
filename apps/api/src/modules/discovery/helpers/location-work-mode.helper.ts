import { WorkModeEnum } from '@job-agent/shared';

/**
 * A location that says the work is remote
 *
 * @type {RegExp}
 */
const REMOTE = /\bremote\b/i;

/**
 * A location that also names an office — the mode stays unknown then
 *
 * @type {RegExp}
 */
const OFFICE = /\b(hybrid|office|on-?\s?site)\b/i;

/**
 * The work mode a location written by a company names — `remote`, or null when it does not say so plainly
 *
 * @param {string | null} location
 *
 * @returns {WorkModeEnum | null}
 */
export function workModeFromLocation(location: string | null): WorkModeEnum | null {
  return location !== null && REMOTE.test(location) && !OFFICE.test(location) ? WorkModeEnum.REMOTE : null;
}
