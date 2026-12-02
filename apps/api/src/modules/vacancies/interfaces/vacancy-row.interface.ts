import type { InferSelectModel } from 'drizzle-orm';

import type { vacancies } from '@job-agent/db';

/**
 * A row of `vacancies`
 */
export type VacancyRowType = InferSelectModel<typeof vacancies>;
