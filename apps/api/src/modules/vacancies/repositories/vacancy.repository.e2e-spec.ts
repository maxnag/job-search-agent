import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { truncateTables } from '@job-agent/db';
import { VacancyActionKindEnum, VacancyStageEnum } from '@job-agent/shared';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import {
  PIPELINE_TABLES,
  insertAction,
  insertMatch,
  insertProfileWithResume,
  insertSource,
  insertVacancy
} from '../../../../test/vacancy-fixtures.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { VacancyRepository } from './vacancy.repository.js';

describe('VacancyRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: VacancyRepository;
  let database: DatabaseService;
  let sourceId: number;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [VacancyRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(VacancyRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, PIPELINE_TABLES);
    sourceId = (await insertSource(database)).source_id;
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  it('finds, updates and closes a vacancy', async () => {
    const vacancy = await insertVacancy(database, sourceId);

    await repository.update(vacancy.vacancy_id, { vacancy_city: 'Haifa' });
    await expect(repository.findOne(vacancy.vacancy_id)).resolves.toMatchObject({ vacancy_city: 'Haifa' });

    await repository.close(vacancy.vacancy_id);

    const closed = await repository.findOne(vacancy.vacancy_id);

    expect(closed?.vacancy_stage).toBe('closed');
    expect(closed?.vacancy_closed_at).toBeInstanceOf(Date);
    await expect(repository.findOne(999)).resolves.toBeUndefined();
  });

  it('finds known vacancies by URL or by dedup key', async () => {
    const byURL = await insertVacancy(database, sourceId);
    const byKey = await insertVacancy(database, sourceId);

    await insertVacancy(database, sourceId);

    const known = await repository.findKnown([byURL.vacancy_url], [byKey.vacancy_dedup_key]);

    expect(known.map(row => row.vacancy_id).toSorted((a, b) => a - b)).toEqual([byURL.vacancy_id, byKey.vacancy_id]);
    await expect(repository.findKnown([], [])).resolves.toEqual([]);
  });

  it('finds a vacancy by its URL', async () => {
    const vacancy = await insertVacancy(database, sourceId);

    await expect(repository.findByURL(vacancy.vacancy_url)).resolves.toMatchObject({ vacancy_id: vacancy.vacancy_id });
    await expect(repository.findByURL('https://careers.example.com/jobs/unknown')).resolves.toBeUndefined();
  });

  it('finds a vacancy by its dedup key within the country given only', async () => {
    const noCountry = await insertVacancy(database, sourceId, { vacancy_dedup_key: 'northwind|data engineer' });

    await insertVacancy(database, sourceId, { vacancy_dedup_key: 'contoso|data engineer', vacancy_dedup_country: 'IL' });

    await expect(repository.findByDedupKey('northwind|data engineer', '')).resolves.toMatchObject({ vacancy_id: noCountry.vacancy_id });
    await expect(repository.findByDedupKey('northwind|data engineer', 'IL')).resolves.toBeUndefined();
    await expect(repository.findByDedupKey('contoso|data engineer', '')).resolves.toBeUndefined();
  });

  describe('create', () => {
    const values = {
      vacancy_url: 'https://jobs.board.example/northwind/8',
      vacancy_title: 'Data Engineer',
      vacancy_company: 'Northwind',
      vacancy_dedup_key: 'northwind|data engineer'
    };

    it('adds a vacancy listed, with no known country', async () => {
      const created = await repository.create({ source_id: sourceId, ...values });

      expect(created).toMatchObject({ ...values, source_id: sourceId, vacancy_stage: 'listed', vacancy_dedup_country: '' });
    });

    it.each([
      ['the URL', { vacancy_dedup_key: 'northwind|another title' }],
      ['the dedup key with no known country', { vacancy_url: 'https://jobs.board.example/northwind/9' }]
    ])('adds nothing when a vacancy has %s already', async (_case, changes) => {
      await repository.create({ source_id: sourceId, ...values });

      await expect(repository.create({ source_id: sourceId, ...values, ...changes })).resolves.toBeUndefined();
    });
  });

  it('finds the vacancies of a source listed and not extracted yet', async () => {
    const listed = await insertVacancy(database, sourceId, { vacancy_stage: VacancyStageEnum.LISTED });

    await insertVacancy(database, sourceId, { vacancy_stage: VacancyStageEnum.EXTRACTED });
    await insertVacancy(database, (await insertSource(database)).source_id, { vacancy_stage: VacancyStageEnum.LISTED });

    await expect(repository.findListedIds(sourceId)).resolves.toEqual([listed.vacancy_id]);
  });

  it('lists the open vacancies of a source only', async () => {
    const open = await insertVacancy(database, sourceId);
    const other = (await insertSource(database)).source_id;

    await insertVacancy(database, sourceId, { vacancy_stage: VacancyStageEnum.CLOSED });
    await insertVacancy(database, other);

    expect((await repository.findOpenBySource(sourceId)).map(row => row.vacancy_id)).toEqual([open.vacancy_id]);
  });

  it('finds the vacancies of a source read at the listing step by URL, at any stage', async () => {
    const readAt = new Date('2026-11-28T10:00:00Z');
    const listed = await insertVacancy(database, sourceId, { vacancy_listing_read_at: readAt, vacancy_level: null });
    const closed = await insertVacancy(database, sourceId, { vacancy_listing_read_at: readAt, vacancy_stage: VacancyStageEnum.CLOSED });
    const unread = await insertVacancy(database, sourceId);
    const notRequested = await insertVacancy(database, sourceId, { vacancy_listing_read_at: readAt });
    const other = await insertVacancy(database, (await insertSource(database)).source_id, { vacancy_listing_read_at: readAt });

    const found = await repository.findListedBySource(sourceId, [
      listed.vacancy_url,
      closed.vacancy_url,
      unread.vacancy_url,
      other.vacancy_url
    ]);

    expect(found.map(vacancy => vacancy.url).toSorted((a, b) => a.localeCompare(b))).toEqual(
      [listed.vacancy_url, closed.vacancy_url].toSorted((a, b) => a.localeCompare(b))
    );
    expect(found.find(vacancy => vacancy.url === listed.vacancy_url)).toEqual({
      url: listed.vacancy_url,
      title: listed.vacancy_title,
      company: listed.vacancy_company,
      country: listed.vacancy_country,
      city: listed.vacancy_city,
      workMode: listed.vacancy_work_mode,
      roleFamily: listed.vacancy_role_family,
      level: null,
      listingReadAt: readAt
    });
    expect(found.some(vacancy => vacancy.url === notRequested.vacancy_url)).toBe(false);
    await expect(repository.findListedBySource(sourceId, [])).resolves.toEqual([]);
  });

  describe('applyScan', () => {
    it('inserts, updates and closes in one go, returning what it wrote', async () => {
      const known = await insertVacancy(database, sourceId);
      const gone = await insertVacancy(database, sourceId);
      const result = await repository.applyScan({
        inserts: [
          {
            source_id: sourceId,
            vacancy_url: 'https://careers.example.com/jobs/new',
            vacancy_title: 'QA Engineer',
            vacancy_company: 'Northwind',
            vacancy_dedup_key: 'northwind|qa engineer',
            vacancy_stage: VacancyStageEnum.SKIPPED
          }
        ],
        updates: [
          { vacancyId: known.vacancy_id, values: { vacancy_city: 'Haifa' } },
          { vacancyId: 999, values: { vacancy_city: 'x' } }
        ],
        closeIds: [gone.vacancy_id],
        recheckIds: [],
        duplicateURLs: []
      });

      expect(result.created).toEqual([{ vacancyId: expect.any(Number) as number, stage: VacancyStageEnum.SKIPPED }]);
      expect(result.updated).toEqual([{ vacancyId: known.vacancy_id, stage: VacancyStageEnum.LISTED }]);
      expect(result.closedIds).toEqual([gone.vacancy_id]);
      await expect(repository.findOne(gone.vacancy_id)).resolves.toMatchObject({ vacancy_stage: VacancyStageEnum.CLOSED });
    });

    it('skips an insert that collides with a stored URL instead of failing the scan', async () => {
      const known = await insertVacancy(database, sourceId);
      const result = await repository.applyScan({
        inserts: [
          {
            source_id: sourceId,
            vacancy_url: known.vacancy_url,
            vacancy_title: 'Backend Developer',
            vacancy_company: 'Northwind',
            vacancy_dedup_key: 'another key'
          }
        ],
        updates: [],
        closeIds: [],
        recheckIds: [],
        duplicateURLs: []
      });

      expect(result.created).toEqual([]);
    });

    it('writes nothing for an empty plan', async () => {
      await expect(repository.applyScan({ inserts: [], updates: [], closeIds: [], recheckIds: [], duplicateURLs: [] })).resolves.toEqual({
        created: [],
        updated: [],
        closedIds: []
      });
    });

    it('rolls the whole scan back when one write fails', async () => {
      const known = await insertVacancy(database, sourceId);

      await expect(
        repository.applyScan({
          inserts: [],
          updates: [{ vacancyId: known.vacancy_id, values: { vacancy_city: 'Haifa', vacancy_title: null as unknown as string } }],
          closeIds: [known.vacancy_id],
          recheckIds: [],
          duplicateURLs: []
        })
      ).rejects.toThrow();
      await expect(repository.findOne(known.vacancy_id)).resolves.toMatchObject({
        vacancy_city: null,
        vacancy_stage: VacancyStageEnum.LISTED
      });
    });
  });

  it('names the vacancies the owner heard about: a card sent or a button pressed', async () => {
    const { resumeId } = await insertProfileWithResume(database, 'developer');
    const carded = await insertVacancy(database, sourceId);
    const pressed = await insertVacancy(database, sourceId);
    const matchedOnly = await insertVacancy(database, sourceId);
    const unknown = await insertVacancy(database, sourceId);

    await insertMatch(database, carded.vacancy_id, resumeId, { vacancy_match_notified_at: new Date() });
    await insertMatch(database, matchedOnly.vacancy_id, resumeId);
    await insertAction(database, pressed.vacancy_id);

    const ids = await repository.findNotifiedIds([carded.vacancy_id, pressed.vacancy_id, matchedOnly.vacancy_id, unknown.vacancy_id]);

    expect(ids.toSorted((a, b) => a - b)).toEqual([carded.vacancy_id, pressed.vacancy_id]);
    await expect(repository.findNotifiedIds([])).resolves.toEqual([]);
  });

  it('leaves out the vacancies the owner skipped last, a card sent or not, and takes back one chosen again', async () => {
    const { resumeId } = await insertProfileWithResume(database, 'developer');
    const carded = await insertVacancy(database, sourceId);
    const pressed = await insertVacancy(database, sourceId);
    const chosenAgain = await insertVacancy(database, sourceId);

    await insertMatch(database, carded.vacancy_id, resumeId, { vacancy_match_notified_at: new Date() });
    await insertAction(database, carded.vacancy_id, VacancyActionKindEnum.SKIPPED);
    await insertAction(database, pressed.vacancy_id, VacancyActionKindEnum.SKIPPED);
    await insertAction(database, chosenAgain.vacancy_id, VacancyActionKindEnum.SKIPPED);
    await insertAction(database, chosenAgain.vacancy_id, VacancyActionKindEnum.INTERESTED);

    await expect(repository.findNotifiedIds([carded.vacancy_id, pressed.vacancy_id, chosenAgain.vacancy_id])).resolves.toEqual([
      chosenAgain.vacancy_id
    ]);
  });
});
