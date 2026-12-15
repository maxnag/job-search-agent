import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { SourceRowType } from '../../search/interfaces/source-row.interface.js';
import { SourceRepository } from '../../search/repositories/source.repository.js';
import type { VacancyRowType } from '../../vacancies/interfaces/vacancy-row.interface.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import { ManualVacancyService } from './manual-vacancy.service.js';

/**
 * Link of a fictional vacancy
 *
 * @type {string}
 */
const URL = 'https://jobs.board.example/northwind/8';

/**
 * The source of the vacancies added by hand
 *
 * @type {SourceRowType}
 */
const MANUAL_SOURCE = { source_id: 3, source_url: 'manual:' } as SourceRowType;

/**
 * A stored vacancy
 *
 * @param {number} vacancyId
 *
 * @returns {VacancyRowType}
 */
function vacancy(vacancyId: number): VacancyRowType {
  return { vacancy_id: vacancyId, vacancy_url: URL } as VacancyRowType;
}

describe('ManualVacancyService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ManualVacancyService;
  let sources: DeepMocked<SourceRepository>;
  let vacancies: DeepMocked<VacancyRepository>;

  beforeEach(async () => {
    sources = createMock<SourceRepository>();
    vacancies = createMock<VacancyRepository>();
    sources.findByURL.mockResolvedValue(MANUAL_SOURCE);
    vacancies.findByURL.mockResolvedValue(undefined);
    vacancies.findByDedupKey.mockResolvedValue(undefined);
    vacancies.create.mockResolvedValue(vacancy(40));
    moduleFixture = await Test.createTestingModule({
      providers: [
        ManualVacancyService,
        { provide: SourceRepository, useValue: sources },
        { provide: VacancyRepository, useValue: vacancies }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(ManualVacancyService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('findOrCreate', () => {
    it('answers the vacancy known by its link, adding nothing', async () => {
      vacancies.findByURL.mockResolvedValue(vacancy(17));

      await expect(subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind Ltd' })).resolves.toEqual({
        vacancyId: 17,
        created: false
      });
      expect(vacancies.findByURL).toHaveBeenCalledWith(URL);
      expect(sources.findByURL).not.toHaveBeenCalled();
      expect(vacancies.create).not.toHaveBeenCalled();
    });

    it('adds a new vacancy under the source of the vacancies added by hand, with the company and title as its dedup key', async () => {
      await expect(subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind Ltd' })).resolves.toEqual({
        vacancyId: 40,
        created: true
      });
      expect(sources.findByURL).toHaveBeenCalledWith('manual:');
      expect(sources.create).not.toHaveBeenCalled();
      expect(vacancies.create).toHaveBeenCalledWith({
        source_id: 3,
        vacancy_url: URL,
        vacancy_title: 'Data Engineer',
        vacancy_company: 'Northwind Ltd',
        vacancy_dedup_key: 'northwind|data engineer'
      });
    });

    it('clips a title longer than 200 characters and a company longer than 120', async () => {
      await subjectUnderTest.findOrCreate({ url: URL, title: 'T'.repeat(201), company: 'C'.repeat(121) });

      const [values] = vacancies.create.mock.calls[0] ?? [];

      expect(values?.vacancy_title).toHaveLength(200);
      expect(values?.vacancy_company).toHaveLength(120);
    });

    it('keeps a title of 200 characters and a company of 120 as they are', async () => {
      await subjectUnderTest.findOrCreate({ url: URL, title: 'T'.repeat(200), company: 'C'.repeat(120) });

      expect(vacancies.create).toHaveBeenCalledWith(
        expect.objectContaining({ vacancy_title: 'T'.repeat(200), vacancy_company: 'C'.repeat(120) })
      );
    });

    it('creates the source of the vacancies added by hand with its first vacancy, a source never scanned', async () => {
      sources.findByURL.mockResolvedValue(undefined);
      sources.create.mockResolvedValue(MANUAL_SOURCE);

      await subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind' });

      expect(sources.create).toHaveBeenCalledWith({ source_name: 'Added by hand', source_url: 'manual:', source_fetch_mode: 'manual' });
      expect(vacancies.create).toHaveBeenCalledWith(expect.objectContaining({ source_id: 3 }));
    });

    it('takes the source another call created at the same moment', async () => {
      sources.findByURL.mockResolvedValueOnce(undefined).mockResolvedValueOnce(MANUAL_SOURCE);
      sources.create.mockResolvedValue(undefined);

      await subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind' });

      expect(vacancies.create).toHaveBeenCalledWith(expect.objectContaining({ source_id: 3 }));
    });

    it('refuses when the source is neither found nor created', async () => {
      sources.findByURL.mockResolvedValue(undefined);
      sources.create.mockResolvedValue(undefined);

      await expect(subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind' })).rejects.toThrow(
        'MANUAL_SOURCE_NOT_CREATED: manual:'
      );
      expect(vacancies.create).not.toHaveBeenCalled();
    });

    it('answers the vacancy of the same link another call added at the same moment', async () => {
      vacancies.create.mockResolvedValue(undefined);
      vacancies.findByURL.mockResolvedValueOnce(undefined).mockResolvedValueOnce(vacancy(41));

      await expect(subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind' })).resolves.toEqual({
        vacancyId: 41,
        created: false
      });
      expect(vacancies.findByDedupKey).not.toHaveBeenCalled();
    });

    it('answers the vacancy of the same company and title with no known country when the link is new', async () => {
      vacancies.create.mockResolvedValue(undefined);
      vacancies.findByDedupKey.mockResolvedValue(vacancy(42));

      await expect(subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind' })).resolves.toEqual({
        vacancyId: 42,
        created: false
      });
      expect(vacancies.findByDedupKey).toHaveBeenCalledWith('northwind|data engineer', '');
    });

    it('refuses when the vacancy is neither added nor found', async () => {
      vacancies.create.mockResolvedValue(undefined);

      await expect(subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind' })).rejects.toThrow(
        'MANUAL_VACANCY_NOT_CREATED'
      );
    });
  });
});
