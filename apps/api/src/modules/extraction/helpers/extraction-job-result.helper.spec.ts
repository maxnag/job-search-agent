import { describe, expect, it } from 'vitest';

import { VacancyExtractionOutcomeEnum } from '../enums/vacancy-extraction-outcome.enum.js';
import { toVacancyExtractionJobResult } from './extraction-job-result.helper.js';

describe('toVacancyExtractionJobResult', () => {
  it('names the vacancy as the queue does and keeps the outcome', () => {
    expect(toVacancyExtractionJobResult({ vacancyId: 7, outcome: VacancyExtractionOutcomeEnum.CLOSED })).toEqual({
      vacancy_id: 7,
      outcome: 'closed'
    });
  });
});
