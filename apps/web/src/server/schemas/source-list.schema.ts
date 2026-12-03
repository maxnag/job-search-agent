import { z } from 'zod';

import { type ISourceListItem, SourceFetchModeEnum, SourceStatusEnum } from '@job-agent/shared';

/**
 * Answer of `GET /api/sources`
 */
export const sourceListSchema = z.array(
  z
    .object({
      source_id: z.number().int(),
      name: z.string(),
      url: z.string(),
      fetch_mode: z.enum(SourceFetchModeEnum),
      is_active: z.boolean(),
      status: z.enum(SourceStatusEnum),
      last_scan_at: z.string().nullable(),
      last_error: z.string().nullable(),
      last_vacancy_at: z.string().nullable(),
      vacancies: z.number().int().nonnegative(),
      open_vacancies: z.number().int().nonnegative(),
      fit: z.number().int().nonnegative(),
      almost: z.number().int().nonnegative(),
      is_viewed: z.boolean()
    })
    .transform(source => ({
      sourceId: source.source_id,
      name: source.name,
      url: source.url,
      fetchMode: source.fetch_mode,
      isActive: source.is_active,
      status: source.status,
      lastScanAt: source.last_scan_at,
      lastError: source.last_error,
      lastVacancyAt: source.last_vacancy_at,
      vacancies: source.vacancies,
      openVacancies: source.open_vacancies,
      fit: source.fit,
      almost: source.almost,
      isViewed: source.is_viewed
    })) satisfies z.ZodType<unknown, ISourceListItem>
);

/**
 * Validated answer of `GET /api/sources`
 */
export type SourceListType = z.infer<typeof sourceListSchema>;
