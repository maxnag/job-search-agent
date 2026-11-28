import { type SQL, sql } from 'drizzle-orm';

import { vacancies } from '@job-agent/db';

import { DEDUP_KEY_SEPARATOR } from '../../vacancies/helpers/vacancy-key.helper.js';

/**
 * The separator as an SQL literal: a bound parameter would make every use of the key a different expression, and a
 * query grouped by the key could not select it
 *
 * @type {SQL}
 */
const SEPARATOR_LITERAL: SQL = sql.raw(`'${DEDUP_KEY_SEPARATOR}'`);

/**
 * The key of the company of a vacancy row: its normalized name, the part of the dedup key before the separator —
 * `Acme Ltd.` and `ACME` have one key
 *
 * @returns {SQL<string>}
 */
export function companyKey(): SQL<string> {
  return sql<string>`split_part(${vacancies.vacancy_dedup_key}, ${SEPARATOR_LITERAL}, 1)`;
}
