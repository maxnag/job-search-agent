import { z } from 'zod';

import { ApplicationStatusEnum, DashboardBucketEnum, DashboardFunnelNodeEnum, type IDashboard } from '@job-agent/shared';

/**
 * A count, never negative
 *
 * @returns {z.ZodNumber}
 */
function count() {
  return z.number().int().nonnegative();
}

/**
 * What happened to the applications within a period
 */
const applicationCountsSchema = z.object({
  sent: count(),
  answered: count(),
  rejected: count(),
  interviews: count(),
  offers: count()
});

/**
 * The vacancies found within a period
 */
const vacancyCountsSchema = z.object({ found: count(), matched: count() });

/**
 * Answer of `GET /api/dashboard` — the summary of the home page
 */
export const dashboardSchema = z
  .object({
    days: z.number().int().positive(),
    bucket: z.enum(DashboardBucketEnum),
    applications: applicationCountsSchema,
    previous_applications: applicationCountsSchema,
    vacancies: vacancyCountsSchema,
    previous_vacancies: vacancyCountsSchema,
    application_statuses: z.object({
      statuses: z.array(z.object({ status: z.enum(ApplicationStatusEnum), count: count() })),
      silent: count(),
      total: count(),
      answered: count()
    }),
    funnel: z.array(z.object({ source: z.enum(DashboardFunnelNodeEnum), target: z.enum(DashboardFunnelNodeEnum), value: count() })),
    activity: z.array(z.object({ at: z.string(), vacancies: count(), applications: count(), answers: count() })),
    stopped_sources: count()
  })
  .transform(({ previous_applications, previous_vacancies, application_statuses, stopped_sources, ...dashboard }) => ({
    ...dashboard,
    previousApplications: previous_applications,
    previousVacancies: previous_vacancies,
    applicationStatuses: application_statuses,
    stoppedSources: stopped_sources
  })) satisfies z.ZodType<unknown, IDashboard>;

/**
 * Validated answer of `GET /api/dashboard`
 */
export type DashboardType = z.infer<typeof dashboardSchema>;
