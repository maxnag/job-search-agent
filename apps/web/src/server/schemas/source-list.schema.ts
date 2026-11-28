import { z } from 'zod';

import { type ISourceListItem, SourceFetchModeEnum, SourceStatusEnum } from '@job-agent/shared';

/**
 * Answer of `GET /api/sources`
 */
export const sourceListSchema = z.array(
  z.object({
    sourceId: z.number().int(),
    name: z.string(),
    url: z.string(),
    fetchMode: z.enum(SourceFetchModeEnum),
    isActive: z.boolean(),
    status: z.enum(SourceStatusEnum),
    lastScanAt: z.string().nullable(),
    lastError: z.string().nullable(),
    lastVacancyAt: z.string().nullable(),
    vacancies: z.number().int().nonnegative(),
    openVacancies: z.number().int().nonnegative(),
    fit: z.number().int().nonnegative(),
    almost: z.number().int().nonnegative()
  }) satisfies z.ZodType<ISourceListItem>
);

/**
 * Validated answer of `GET /api/sources`
 */
export type SourceListType = z.infer<typeof sourceListSchema>;
