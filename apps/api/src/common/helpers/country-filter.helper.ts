import { z } from 'zod';

import { NO_COUNTRY } from '@job-agent/shared';

/**
 * A value of the country filter of a query: a two-letter code, or `NO_COUNTRY` for the vacancies with no country
 *
 * @returns {z.ZodType<string>}
 */
export function countryFilterValue() {
  return z.union([z.literal(NO_COUNTRY), z.string().trim().length(2)]);
}
