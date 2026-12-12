import type { ComboboxItem } from '@mantine/core';

import { NO_COUNTRY } from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from './default-countries.constants';

/**
 * How a country of a filter reads: its code, or the label of the vacancies with no country
 *
 * @param {string} country
 * @param {string} noCountryLabel
 *
 * @returns {string}
 */
export function countryLabel(country: string, noCountryLabel: string): string {
  return country === NO_COUNTRY ? noCountryLabel : country;
}

/**
 * Entries of a country select: the default countries first — no country before them all —, then the countries the
 * records have and the ones the address names, each once
 *
 * @param {readonly string[]} countries
 * @param {string} noCountryLabel
 *
 * @returns {ComboboxItem[]}
 */
export function countryOptions(countries: readonly string[], noCountryLabel: string): ComboboxItem[] {
  return [...new Set([...DEFAULT_COUNTRIES, ...countries])].map(value => ({ value, label: countryLabel(value, noCountryLabel) }));
}
