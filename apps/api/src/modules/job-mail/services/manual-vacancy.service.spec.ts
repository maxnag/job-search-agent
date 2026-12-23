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
 * Dedup key of that vacancy
 *
 * @type {string}
 */
const DEDUP_KEY = 'northwind|data engineer';

/**
 * The source of the vacancies added by hand
 *
 * @type {SourceRowType}
 */
const MANUAL_SOURCE = { source_id: 3, source_url: 'manual:' } as SourceRowType;

/**
 * A stored vacancy, the one of the link unless told otherwise
 *
 * @param {number} vacancyId
 * @param {Partial<VacancyRowType>} [values]
 *
 * @returns {VacancyRowType}
 */
function vacancy(vacancyId: number, values: Partial<VacancyRowType> = {}): VacancyRowType {
  return { vacancy_id: vacancyId, vacancy_url: URL, vacancy_dedup_key: DEDUP_KEY, vacancy_dedup_country: '', ...values } as VacancyRowType;
}

/**
 * A stored vacancy with the same company and title at another link
 *
 * @param {number} vacancyId
 * @param {string} country Empty when unknown
 *
 * @returns {VacancyRowType}
 */
function sameTitle(vacancyId: number, country: string): VacancyRowType {
  return vacancy(vacancyId, { vacancy_url: `https://jobs.other.example/${vacancyId}`, vacancy_dedup_country: country });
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
    vacancies.findKnown.mockResolvedValue([]);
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
      vacancies.findKnown.mockResolvedValue([sameTitle(16, ''), vacancy(17)]);

      await expect(subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind Ltd' })).resolves.toEqual({
        vacancyId: 17,
        created: false
      });
      expect(vacancies.findKnown).toHaveBeenCalledWith([URL], [DEDUP_KEY]);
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
        vacancy_dedup_key: DEDUP_KEY,
        vacancy_dedup_country: ''
      });
    });

    it.each([
      { name: 'in the same country', rows: [sameTitle(50, ''), sameTitle(51, 'IL')], country: 'IL', expected: 51 },
      { name: 'listed without a country', rows: [sameTitle(51, 'UA'), sameTitle(52, '')], country: 'IL', expected: 52 },
      {
        name: 'listed first, when the country is not known',
        rows: [sameTitle(54, 'UA'), sameTitle(53, 'IL')],
        country: undefined,
        expected: 53
      }
    ])('answers the vacancy of the same company and title $name', async ({ rows, country, expected }) => {
      vacancies.findKnown.mockResolvedValue(rows);

      await expect(subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind', country })).resolves.toEqual({
        vacancyId: expected,
        created: false
      });
      expect(vacancies.create).not.toHaveBeenCalled();
    });

    it('adds a vacancy when the one of the same company and title is in another country', async () => {
      vacancies.findKnown.mockResolvedValue([sameTitle(55, 'UA')]);

      await expect(
        subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind', country: 'IL' })
      ).resolves.toEqual({ vacancyId: 40, created: true });
      expect(vacancies.create).toHaveBeenCalledWith(expect.objectContaining({ vacancy_dedup_country: 'IL' }));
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
      vacancies.findKnown.mockResolvedValueOnce([]).mockResolvedValueOnce([vacancy(41)]);

      await expect(subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind' })).resolves.toEqual({
        vacancyId: 41,
        created: false
      });
    });

    it('answers the vacancy of the same company and title another call added at the same moment', async () => {
      vacancies.create.mockResolvedValue(undefined);
      vacancies.findKnown.mockResolvedValueOnce([]).mockResolvedValueOnce([sameTitle(42, '')]);

      await expect(subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind' })).resolves.toEqual({
        vacancyId: 42,
        created: false
      });
    });

    it('refuses when the vacancy is neither added nor found', async () => {
      vacancies.create.mockResolvedValue(undefined);

      await expect(subjectUnderTest.findOrCreate({ url: URL, title: 'Data Engineer', company: 'Northwind' })).rejects.toThrow(
        'MANUAL_VACANCY_NOT_CREATED'
      );
    });
  });
});
