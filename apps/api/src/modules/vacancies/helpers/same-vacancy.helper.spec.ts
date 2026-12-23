import { describe, expect, it } from 'vitest';

import type { VacancyRowType } from '../interfaces/vacancy-row.interface.js';
import { UNKNOWN_COUNTRY, sameVacancy } from './same-vacancy.helper.js';

/**
 * A known vacancy of the key in a country
 *
 * @param {number} id
 * @param {string} country
 *
 * @returns {VacancyRowType}
 */
function row(id: number, country: string): VacancyRowType {
  return { vacancy_id: id, vacancy_dedup_country: country } as VacancyRowType;
}

describe('sameVacancy', () => {
  const [israel, unknown] = [row(1, 'IL'), row(2, UNKNOWN_COUNTRY)];

  it.each([
    ['the one of its country', [unknown, israel], 'IL', 1],
    ['the one listed without a country', [israel, unknown], 'UA', 2],
    ['nothing in another known country', [israel], 'UA', undefined],
    ['the one without a country for a position without one', [israel, unknown], UNKNOWN_COUNTRY, 2],
    ['the earliest for a position without a country', [israel, row(3, 'UA')], UNKNOWN_COUNTRY, 1],
    ['nothing among no rows', undefined, 'IL', undefined]
  ])('finds %s', (_name, rows, country, id) => {
    expect(sameVacancy(rows, country)?.vacancy_id).toBe(id);
  });
});
