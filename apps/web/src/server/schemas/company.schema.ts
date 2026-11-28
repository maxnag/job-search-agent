import { z } from 'zod';

import type { ICompanySummary } from '@job-agent/shared';

/**
 * Answer of `GET /api/companies/:key` — one company, as every row of the list too
 */
export const companySchema = z.object({
  companyKey: z.string(),
  name: z.string(),
  vacancies: z.number().int().nonnegative(),
  closed: z.number().int().nonnegative(),
  fit: z.number().int().nonnegative(),
  almost: z.number().int().nonnegative(),
  interested: z.number().int().nonnegative(),
  applied: z.number().int().nonnegative(),
  countries: z.array(z.string()),
  sources: z.array(z.object({ sourceId: z.number().int(), name: z.string() })),
  lastSeenAt: z.string()
}) satisfies z.ZodType<ICompanySummary>;

/**
 * Validated company
 */
export type CompanyType = z.infer<typeof companySchema>;
