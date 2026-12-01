import type { IVacancyExtractionSummary } from './vacancy-extraction-summary.interface.js';

/**
 * The result of an `extract-vacancy` job as BullMQ stores it — the summary under the names of the queue
 */
export interface IVacancyExtractionJobResult extends Omit<IVacancyExtractionSummary, 'vacancyId'> {
  /**
   * The vacancy
   *
   * @var {number}
   */
  readonly vacancy_id: number;
}
