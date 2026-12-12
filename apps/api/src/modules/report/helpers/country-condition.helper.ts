import { type SQL, inArray, isNull, or } from 'drizzle-orm';

import { vacancies } from '@job-agent/db';
import { NO_COUNTRY } from '@job-agent/shared';

/**
 * The condition of a country filter on a vacancy row: in one of the countries, or with no country when the filter
 * names `NO_COUNTRY`; none for an empty filter — every country
 *
 * @param {string[]} [countries] Country codes, `NO_COUNTRY` among them or not
 *
 * @returns {SQL | undefined}
 */
export function countryCondition(countries: readonly string[] | undefined): SQL | undefined {
  if (!countries?.length) {
    return undefined;
  }

  const codes = countries.filter(country => country !== NO_COUNTRY).map(country => country.toUpperCase());

  return or(
    codes.length ? inArray(vacancies.vacancy_country, codes) : undefined,
    countries.includes(NO_COUNTRY) ? isNull(vacancies.vacancy_country) : undefined
  );
}
