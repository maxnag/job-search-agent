import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sourceCandidates, truncateTables, viewedRecords } from '@job-agent/db';
import {
  ATSKindEnum,
  SortOrderEnum,
  SourceCandidateSortEnum,
  SourceCandidateStatusEnum,
  SourceFetchModeEnum,
  SourceSortEnum,
  SourceStatusEnum,
  VacancyMatchVerdictEnum,
  VacancyStageEnum,
  ViewedKindEnum
} from '@job-agent/shared';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import { PIPELINE_TABLES, insertMatch, insertProfileWithResume, insertSource, insertVacancy } from '../../../../test/vacancy-fixtures.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { SourceListRepository } from './source-list.repository.js';

describe('SourceListRepository (e2e)', () => {
  const BY_NAME = { sort: SourceSortEnum.NAME, order: SortOrderEnum.ASC };
  const LATEST = { sort: SourceCandidateSortEnum.CHECKED_AT, order: SortOrderEnum.DESC };
  let moduleFixture: TestingModule;
  let repository: SourceListRepository;
  let database: DatabaseService;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [SourceListRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(SourceListRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, [viewedRecords, sourceCandidates, ...PIPELINE_TABLES]);
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  describe('findAll', () => {
    it('lists every source by name with its counts, a source without vacancies too', async () => {
      const board = await insertSource(database, { source_name: 'acme', source_fetch_mode: SourceFetchModeEnum.ATS });

      await insertSource(database, { source_name: 'Bare', source_is_active: false });
      const { resumeId } = await insertProfileWithResume(database, 'developer');
      const fit = await insertVacancy(database, board.source_id, { vacancy_stage: VacancyStageEnum.EXTRACTED, vacancy_country: 'IL' });
      const almost = await insertVacancy(database, board.source_id, { vacancy_stage: VacancyStageEnum.EXTRACTED, vacancy_country: 'UA' });

      await insertVacancy(database, board.source_id, { vacancy_stage: VacancyStageEnum.CLOSED, vacancy_country: 'IL' });
      await insertMatch(database, fit.vacancy_id, resumeId);
      await insertMatch(database, almost.vacancy_id, resumeId, { vacancy_match_verdict: VacancyMatchVerdictEnum.ALMOST });

      const sources = await repository.findAll({}, BY_NAME);

      expect(sources.map(source => source.name)).toEqual(['acme', 'Bare']);
      expect(sources[0]).toMatchObject({ vacancies: 3, openVacancies: 2, fit: 1, almost: 1 });
      expect(sources[0]?.lastVacancyAt).toBeInstanceOf(Date);
      expect(sources[1]).toMatchObject({ vacancies: 0, openVacancies: 0, fit: 0, almost: 0, lastVacancyAt: null });
    });

    it('sorts by id in either direction and tells the opened source', async () => {
      const first = (await insertSource(database, { source_name: 'Northwind' })).source_id;
      const second = (await insertSource(database, { source_name: 'Acme' })).source_id;

      await database.db.insert(viewedRecords).values({ viewed_record_kind: ViewedKindEnum.SOURCE, viewed_record_key: String(second) });

      const ascending = await repository.findAll({}, { sort: SourceSortEnum.ID, order: SortOrderEnum.ASC });
      const descending = await repository.findAll({}, { sort: SourceSortEnum.ID, order: SortOrderEnum.DESC });

      expect(ascending.map(source => [source.sourceId, source.isViewed])).toEqual([
        [first, false],
        [second, true]
      ]);
      expect(descending.map(source => source.sourceId)).toEqual([second, first]);
    });

    it('counts the open, fit and almost vacancies only in the countries asked for', async () => {
      const source = await insertSource(database);
      const { resumeId } = await insertProfileWithResume(database, 'developer');
      const israel = await insertVacancy(database, source.source_id, { vacancy_stage: VacancyStageEnum.EXTRACTED, vacancy_country: 'IL' });
      const britain = await insertVacancy(database, source.source_id, { vacancy_stage: VacancyStageEnum.EXTRACTED, vacancy_country: 'GB' });

      await insertMatch(database, israel.vacancy_id, resumeId);
      await insertMatch(database, britain.vacancy_id, resumeId);

      const nowhere = await insertVacancy(database, source.source_id, { vacancy_stage: VacancyStageEnum.EXTRACTED, vacancy_country: null });

      await insertMatch(database, nowhere.vacancy_id, resumeId);

      const [counted] = await repository.findAll({ countries: ['il', 'UA'] }, BY_NAME);
      const [withNoCountry] = await repository.findAll({ countries: ['none', 'IL'] }, BY_NAME);

      expect(counted).toMatchObject({ vacancies: 3, openVacancies: 1, fit: 1 });
      expect(withNoCountry).toMatchObject({ vacancies: 3, openVacancies: 2, fit: 2 });
    });

    it('selects by status, kind and switch', async () => {
      await insertSource(database, { source_name: 'Blocked', source_status: SourceStatusEnum.BLOCKED });
      await insertSource(database, { source_name: 'Off', source_is_active: false, source_fetch_mode: SourceFetchModeEnum.ATS });

      const names = async (filter: Parameters<SourceListRepository['findAll']>[0]): Promise<string[]> =>
        (await repository.findAll(filter, BY_NAME)).map(source => source.name);

      expect(await names({ status: SourceStatusEnum.BLOCKED })).toEqual(['Blocked']);
      expect(await names({ fetchMode: SourceFetchModeEnum.ATS })).toEqual(['Off']);
      expect(await names({ active: true })).toEqual(['Blocked']);
    });
  });

  describe('findCandidates', () => {
    it('lists the candidates of a status, the latest checked first, with the source an added one became', async () => {
      const source = await insertSource(database, { source_name: 'Northwind' });

      await database.db.insert(sourceCandidates).values([
        {
          source_candidate_ats_kind: ATSKindEnum.LEVER,
          source_candidate_board: 'northwind',
          source_candidate_company: 'Northwind',
          source_candidate_status: SourceCandidateStatusEnum.ADDED,
          source_candidate_checked_at: new Date('2026-11-24T10:00:00Z'),
          source_id: source.source_id
        },
        {
          source_candidate_ats_kind: ATSKindEnum.GREENHOUSE,
          source_candidate_board: 'contoso',
          source_candidate_company: 'Contoso',
          source_candidate_status: SourceCandidateStatusEnum.PROPOSED,
          source_candidate_checked_at: new Date('2026-11-25T10:00:00Z')
        }
      ]);

      const all = await repository.findCandidates(LATEST);
      const proposed = await repository.findCandidates(LATEST, SourceCandidateStatusEnum.PROPOSED);

      expect(all.map(candidate => candidate.company)).toEqual(['Contoso', 'Northwind']);
      expect(all[1]).toMatchObject({ sourceId: source.source_id, sourceName: 'Northwind' });
      const byId = await repository.findCandidates({ sort: SourceCandidateSortEnum.ID, order: SortOrderEnum.ASC });

      expect(byId.map(candidate => candidate.company)).toEqual(['Northwind', 'Contoso']);
      await database.db
        .insert(viewedRecords)
        .values({ viewed_record_kind: ViewedKindEnum.SOURCE_CANDIDATE, viewed_record_key: String(byId[0]?.sourceCandidateId) });
      expect((await repository.findCandidates(LATEST)).map(candidate => candidate.isViewed)).toEqual([false, true]);
      expect(proposed).toHaveLength(1);
      expect(proposed[0]).toMatchObject({ company: 'Contoso', sourceId: null, sourceName: null });
    });
  });
});
