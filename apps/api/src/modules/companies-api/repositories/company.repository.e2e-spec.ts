import { randomUUID } from 'node:crypto';

import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { truncateTables, viewedRecords } from '@job-agent/db';
import {
  CompanySortEnum,
  SortOrderEnum,
  VacancyActionKindEnum,
  VacancyMatchVerdictEnum,
  VacancyStageEnum,
  ViewedKindEnum
} from '@job-agent/shared';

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
import type { ICompanyPageRequest } from '../interfaces/company-filter.interface.js';
import { CompanyRepository } from './company.repository.js';

const BY_MATCHED: ICompanyPageRequest = { page: 1, pageSize: 25, sort: CompanySortEnum.MATCHED, order: SortOrderEnum.DESC };

describe('CompanyRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: CompanyRepository;
  let database: DatabaseService;

  /**
   * A vacancy of a company under the given spelling; the key is the normalized name, as the dedup writes it
   *
   * @param {number} sourceId
   * @param {string} company
   * @param {string} key
   * @param {Partial<Record<string, unknown>>} [values]
   *
   * @returns {Promise<number>}
   */
  async function vacancyOf(sourceId: number, company: string, key: string, values: Record<string, unknown> = {}): Promise<number> {
    const row = await insertVacancy(database, sourceId, {
      vacancy_company: company,
      vacancy_dedup_key: `${key}|developer ${randomUUID()}`,
      vacancy_country: 'IL',
      vacancy_stage: VacancyStageEnum.EXTRACTED,
      ...values
    });

    return row.vacancy_id;
  }

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [CompanyRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(CompanyRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, [viewedRecords, ...PIPELINE_TABLES]);
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  it('groups two spellings of one company and counts each vacancy by its best verdict', async () => {
    const first = await insertSource(database, { source_name: 'Acme board' });
    const second = await insertSource(database, { source_name: 'Alerts' });
    const { resumeId: developer } = await insertProfileWithResume(database, 'developer');
    const { resumeId: lead } = await insertProfileWithResume(database, 'lead');
    const fitForOne = await vacancyOf(first.source_id, 'Acme Ltd.', 'acme');
    const almostForBoth = await vacancyOf(first.source_id, 'ACME', 'acme', { vacancy_country: 'UA' });
    const noFit = await vacancyOf(second.source_id, 'ACME', 'acme');

    await insertMatch(database, fitForOne, developer, { vacancy_match_verdict: VacancyMatchVerdictEnum.FIT });
    await insertMatch(database, fitForOne, lead, { vacancy_match_verdict: VacancyMatchVerdictEnum.ALMOST });
    await insertMatch(database, almostForBoth, developer, { vacancy_match_verdict: VacancyMatchVerdictEnum.ALMOST });
    await insertMatch(database, almostForBoth, lead, { vacancy_match_verdict: VacancyMatchVerdictEnum.ALMOST });
    await insertMatch(database, noFit, developer, { vacancy_match_verdict: VacancyMatchVerdictEnum.NO_FIT });
    await insertAction(database, fitForOne, VacancyActionKindEnum.INTERESTED);
    await insertAction(database, fitForOne, VacancyActionKindEnum.APPLIED);
    await insertAction(database, noFit, VacancyActionKindEnum.INTERESTED);

    const page = await repository.findPage({}, BY_MATCHED);

    expect(page.total).toBe(1);
    expect(page.companies[0]).toMatchObject({
      companyKey: 'acme',
      name: 'ACME',
      vacancies: 3,
      closed: 0,
      fit: 1,
      almost: 1,
      interested: 1,
      applied: 1,
      countries: ['IL', 'UA'],
      sources: [
        { sourceId: first.source_id, name: 'Acme board' },
        { sourceId: second.source_id, name: 'Alerts' }
      ]
    });
  });

  it('leaves the closed vacancies out unless asked for, and counts them apart', async () => {
    const source = await insertSource(database);

    await vacancyOf(source.source_id, 'Acme', 'acme');
    await vacancyOf(source.source_id, 'Acme', 'acme', { vacancy_stage: VacancyStageEnum.CLOSED });
    await vacancyOf(source.source_id, 'Gone', 'gone', { vacancy_stage: VacancyStageEnum.CLOSED });

    const open = await repository.findPage({}, BY_MATCHED);
    const all = await repository.findPage({ closed: true }, BY_MATCHED);

    expect(open.companies.map(company => company.companyKey)).toEqual(['acme']);
    expect(all.companies.find(company => company.companyKey === 'acme')).toMatchObject({ vacancies: 1, closed: 1 });
    expect(all.total).toBe(2);
  });

  it('tells the opened company, its vacancies counted once each', async () => {
    const source = await insertSource(database);

    await vacancyOf(source.source_id, 'Acme', 'acme');
    await database.db.insert(viewedRecords).values({ viewed_record_kind: ViewedKindEnum.COMPANY, viewed_record_key: 'acme' });

    expect((await repository.findPage({}, BY_MATCHED)).companies[0]).toMatchObject({ vacancies: 1, isViewed: true });
  });

  it('keeps only the companies with a fitting vacancy when asked, by country and by name', async () => {
    const source = await insertSource(database);
    const { resumeId } = await insertProfileWithResume(database, 'developer');
    const fit = await vacancyOf(source.source_id, 'Acme', 'acme');

    await insertMatch(database, fit, resumeId);
    await vacancyOf(source.source_id, 'Contoso', 'contoso');
    await vacancyOf(source.source_id, 'Northwind', 'northwind', { vacancy_country: 'GB' });
    await vacancyOf(source.source_id, 'Fabrikam', 'fabrikam', { vacancy_country: null });

    const keys = async (filter: Parameters<CompanyRepository['findPage']>[0]): Promise<string[]> =>
      (await repository.findPage(filter, BY_MATCHED)).companies.map(company => company.companyKey);

    expect(await keys({ matched: true })).toEqual(['acme']);
    expect((await keys({ countries: ['il'] })).sort((left, right) => left.localeCompare(right))).toEqual(['acme', 'contoso']);
    expect(await keys({ countries: ['none'] })).toEqual(['fabrikam']);
    expect(await keys({ query: 'tos' })).toEqual(['contoso']);
    expect(await keys({ companyKey: 'northwind' })).toEqual(['northwind']);
  });

  it('orders by the order asked for, the key among equals, and pages with the number of all of them', async () => {
    const source = await insertSource(database);

    await vacancyOf(source.source_id, 'contoso', 'contoso');
    await vacancyOf(source.source_id, 'Acme', 'acme');
    await vacancyOf(source.source_id, 'Acme', 'acme');
    await vacancyOf(source.source_id, 'Northwind', 'northwind');

    const byName = await repository.findPage({}, { ...BY_MATCHED, sort: CompanySortEnum.NAME, order: SortOrderEnum.ASC });
    const byVacancies = await repository.findPage({}, { ...BY_MATCHED, sort: CompanySortEnum.VACANCIES, pageSize: 1, page: 1 });
    const second = await repository.findPage(
      {},
      { ...BY_MATCHED, sort: CompanySortEnum.NAME, order: SortOrderEnum.ASC, page: 2, pageSize: 2 }
    );

    expect(byName.companies.map(company => company.companyKey)).toEqual(['acme', 'contoso', 'northwind']);
    expect(byVacancies.companies.map(company => company.companyKey)).toEqual(['acme']);
    expect(byVacancies.total).toBe(3);
    expect(second.companies.map(company => company.companyKey)).toEqual(['northwind']);
  });
});
