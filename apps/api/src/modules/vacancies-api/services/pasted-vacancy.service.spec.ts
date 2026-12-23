import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { BadGatewayException, BadRequestException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HebrewRequirementEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import type { VacancyExtractionType } from '../../extraction/schemas/vacancy-extraction.schema.js';
import { VacancyExtractionOrchestrator } from '../../extraction/services/vacancy-extraction.orchestrator.js';
import { VacancyExtractionService } from '../../extraction/services/vacancy-extraction.service.js';
import { ManualVacancyService } from '../../job-mail/services/manual-vacancy.service.js';
import { VacancyMatchingService } from '../../matching/services/vacancy-matching.service.js';
import type { VacancyRowType } from '../../vacancies/interfaces/vacancy-row.interface.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { PastedVacancyService } from './pasted-vacancy.service.js';

const BODY = { url: 'https://jobs.board.example/northwind/8', pageTitle: 'Data Engineer', text: 'Northwind is hiring a data engineer' };

const EXTRACTION: VacancyExtractionType = {
  is_open: true,
  title: 'Data Engineer',
  company: 'Northwind',
  level: null,
  country: 'IL',
  city: null,
  work_mode: null,
  programming_languages: [],
  frameworks: [],
  years_required: null,
  hebrew: HebrewRequirementEnum.NONE,
  summary: 'Data pipelines.'
};

describe('PastedVacancyService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: PastedVacancyService;
  let extraction: DeepMocked<VacancyExtractionService>;
  let orchestrator: DeepMocked<VacancyExtractionOrchestrator>;
  let matching: DeepMocked<VacancyMatchingService>;
  let manual: DeepMocked<ManualVacancyService>;
  let vacancies: DeepMocked<VacancyRepository>;

  beforeEach(async () => {
    extraction = createMock<VacancyExtractionService>();
    orchestrator = createMock<VacancyExtractionOrchestrator>();
    matching = createMock<VacancyMatchingService>();
    manual = createMock<ManualVacancyService>();
    vacancies = createMock<VacancyRepository>();
    extraction.extractPasted.mockResolvedValue({ data: EXTRACTION, model: 'test' });
    orchestrator.storeExtraction.mockResolvedValue({ verdicts: { fit: 1, almost: 0, no_fit: 0 }, notifiableMatchIds: [5], unreadable: 0 });
    manual.findOrCreate.mockResolvedValue({ vacancyId: 7, created: false });
    moduleFixture = await Test.createTestingModule({
      providers: [
        PastedVacancyService,
        { provide: VacancyExtractionService, useValue: extraction },
        { provide: VacancyExtractionOrchestrator, useValue: orchestrator },
        { provide: VacancyMatchingService, useValue: matching },
        { provide: ManualVacancyService, useValue: manual },
        { provide: VacancyRepository, useValue: vacancies },
        { provide: ConfigService, useValue: createConfigMock({ VACANCY_TEXT_MAX_CHARS: 1000, VACANCY_MIN_TEXT_CHARS: 10 }) }
      ]
    }).compile();
    subjectUnderTest = moduleFixture.get(PastedVacancyService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('stores the vacancy without a page hash, so the crawler reads its page anew, and sends no card', async () => {
    const vacancy = { vacancy_id: 7, vacancy_data: { title: 'x' }, vacancy_text_hash: 'hash-of-the-page' } as unknown as VacancyRowType;

    vacancies.findOne.mockResolvedValue(vacancy);

    await expect(subjectUnderTest.add(BODY)).resolves.toBe(7);
    expect(manual.findOrCreate).toHaveBeenCalledWith({ url: BODY.url, title: 'Data Engineer', company: 'Northwind', country: 'IL' });
    expect(orchestrator.storeExtraction).toHaveBeenCalledWith(vacancy, expect.objectContaining({ title: 'Data Engineer' }), {
      vacancy_text_hash: null,
      vacancy_closed_at: null
    });
    expect(matching.markShown).toHaveBeenCalledWith([5]);
  });

  it.each([
    ['a short text', { ...BODY, text: ' a  b ' }, BadRequestException],
    ['a page of LinkedIn without a vacancy', { ...BODY, url: 'https://www.linkedin.com/feed/' }, UnprocessableEntityException]
  ])('refuses %s before the LLM', async (_name, body, error) => {
    await expect(subjectUnderTest.add(body)).rejects.toThrow(error);
    expect(extraction.extractPasted).not.toHaveBeenCalled();
  });

  it('writes nothing for a text that is not a vacancy', async () => {
    extraction.extractPasted.mockResolvedValue({ data: { ...EXTRACTION, is_open: false }, model: 'test' });

    await expect(subjectUnderTest.add(BODY)).rejects.toThrow(UnprocessableEntityException);
    expect(manual.findOrCreate).not.toHaveBeenCalled();
  });

  it('writes nothing when the LLM fails', async () => {
    extraction.extractPasted.mockRejectedValue(new Error('LLM_OUTPUT_SCHEMA_INVALID: x'));

    await expect(subjectUnderTest.add(BODY)).rejects.toThrow(BadGatewayException);
    expect(manual.findOrCreate).not.toHaveBeenCalled();
  });
});
