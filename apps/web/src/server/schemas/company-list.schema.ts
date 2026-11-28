import { z } from 'zod';

import type { ICompanyListPage } from '@job-agent/shared';

import { companySchema } from './company.schema';

/**
 * Answer of `GET /api/companies` — one page of the list
 */
export const companyListSchema = z.object({
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  companies: z.array(companySchema)
}) satisfies z.ZodType<ICompanyListPage>;

/**
 * Validated answer of `GET /api/companies`
 */
export type CompanyListType = z.infer<typeof companyListSchema>;
