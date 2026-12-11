import { NO_COUNTRY } from '@job-agent/shared';

/**
 * Countries every list starts with when its address names none — the vacancies with no country first, then the target
 * market: Israel and Ukraine. The lists of vacancies, applications and companies and the counts of the sources take
 * their default from here; a list the owner clears shows every country
 *
 * @type {readonly string[]}
 */
export const DEFAULT_COUNTRIES: readonly string[] = [NO_COUNTRY, 'IL', 'UA'];
