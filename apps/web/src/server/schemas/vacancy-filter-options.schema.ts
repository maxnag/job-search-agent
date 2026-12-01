import { z } from 'zod';

import type { IVacancyFilterOptions } from '@job-agent/shared';

/**
 * Answer of `GET /api/vacancies/filters` — the values the filters of the list offer
 */
export const vacancyFilterOptionsSchema = z.object({
  sources: z.array(
    z.object({ source_id: z.number().int(), name: z.string() }).transform(source => ({ sourceId: source.source_id, name: source.name }))
  ),
  countries: z.array(z.string()),
  cities: z.array(z.object({ country: z.string().nullable(), city: z.string() }))
}) satisfies z.ZodType<unknown, IVacancyFilterOptions>;

/**
 * Validated answer of `GET /api/vacancies/filters`
 */
export type VacancyFilterOptionsType = z.infer<typeof vacancyFilterOptionsSchema>;
