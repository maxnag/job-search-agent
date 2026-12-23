import type { VacancyRowType } from '../interfaces/vacancy-row.interface.js';

/**
 * Country of the dedup key of a vacancy whose country was not known when it was listed
 *
 * @type {string}
 */
export const UNKNOWN_COUNTRY = '';

/**
 * The known vacancy a position is, among the ones with its company + title key: the same country, else the one listed
 * without a country; a position without a country is the one listed without a country, else the earliest. Two known
 * countries are never one vacancy
 *
 * @param {ReadonlyArray<VacancyRowType> | undefined} rows Rows of the key, earliest first
 * @param {string} country Country of the position, empty when unknown
 *
 * @returns {VacancyRowType | undefined}
 */
export function sameVacancy(rows: readonly VacancyRowType[] | undefined, country: string): VacancyRowType | undefined {
  const unknown = rows?.find(row => row.vacancy_dedup_country === UNKNOWN_COUNTRY);

  if (country === UNKNOWN_COUNTRY) {
    return unknown ?? rows?.[0];
  }

  return rows?.find(row => row.vacancy_dedup_country === country) ?? unknown;
}
