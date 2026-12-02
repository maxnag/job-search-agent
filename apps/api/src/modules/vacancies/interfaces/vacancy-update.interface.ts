import type { VacancyInsertType } from './vacancy-insert.interface.js';

/**
 * Columns of `vacancies` a scan may change
 */
export type VacancyUpdateType = Partial<Omit<VacancyInsertType, 'vacancy_id' | 'source_id' | 'dt_create' | 'dt_update'>>;
