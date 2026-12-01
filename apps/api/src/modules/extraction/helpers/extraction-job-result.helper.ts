import type { IVacancyExtractionJobResult } from '../interfaces/vacancy-extraction-job-result.interface.js';
import type { IVacancyExtractionSummary } from '../interfaces/vacancy-extraction-summary.interface.js';

/**
 * The summary of an extraction as the result of its `extract-vacancy` job
 *
 * @param {IVacancyExtractionSummary} summary
 *
 * @returns {IVacancyExtractionJobResult}
 */
export function toVacancyExtractionJobResult(summary: IVacancyExtractionSummary): IVacancyExtractionJobResult {
  const { vacancyId, ...rest } = summary;

  return { vacancy_id: vacancyId, ...rest };
}
