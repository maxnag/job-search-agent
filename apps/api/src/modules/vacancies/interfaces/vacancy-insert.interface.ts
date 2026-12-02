import type { InferInsertModel } from 'drizzle-orm';

import type { vacancies } from '@job-agent/db';

/**
 * Values of a new row of `vacancies`
 */
export type VacancyInsertType = InferInsertModel<typeof vacancies>;
