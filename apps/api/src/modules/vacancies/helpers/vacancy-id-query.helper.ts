/**
 * A query that may be the id of a vacancy: digits only
 *
 * @type {RegExp}
 */
const VACANCY_ID_QUERY = /^\d+$/;

/**
 * The largest id a vacancy can have — its column is `integer`
 *
 * @type {number}
 */
const MAX_VACANCY_ID = 2_147_483_647;

/**
 * The vacancy id a search text names — digits only, within the range of the column; undefined for any other text
 *
 * @param {string} text
 *
 * @returns {number | undefined}
 */
export function vacancyIdOfQuery(text: string): number | undefined {
  if (!VACANCY_ID_QUERY.test(text)) {
    return undefined;
  }

  const id = +text;

  return id <= MAX_VACANCY_ID ? id : undefined;
}
