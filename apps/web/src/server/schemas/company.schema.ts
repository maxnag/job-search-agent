import { z } from 'zod';

import type { ICompanySummary } from '@job-agent/shared';

/**
 * Answer of `GET /api/companies/:key` — one company, as every row of the list too
 */
export const companySchema = z
  .object({
    company_key: z.string(),
    name: z.string(),
    vacancies: z.number().int().nonnegative(),
    closed: z.number().int().nonnegative(),
    fit: z.number().int().nonnegative(),
    almost: z.number().int().nonnegative(),
    interested: z.number().int().nonnegative(),
    applied: z.number().int().nonnegative(),
    countries: z.array(z.string()),
    sources: z.array(
      z.object({ source_id: z.number().int(), name: z.string() }).transform(source => ({ sourceId: source.source_id, name: source.name }))
    ),
    last_seen_at: z.string(),
    is_viewed: z.boolean()
  })
  .transform(({ company_key, last_seen_at, is_viewed, ...company }) => ({
    ...company,
    companyKey: company_key,
    lastSeenAt: last_seen_at,
    isViewed: is_viewed
  })) satisfies z.ZodType<unknown, ICompanySummary>;

/**
 * Validated company
 */
export type CompanyType = z.infer<typeof companySchema>;
