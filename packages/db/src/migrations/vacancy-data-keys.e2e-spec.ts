import { readFile } from 'node:fs/promises';

import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { SourceFetchModeEnum, SourceStatusEnum, VacancyStageEnum } from '@job-agent/shared';

import { parseDBEnv } from '../env/db-env.schema.js';
import type { IDatabaseConnection } from '../interfaces/database-connection.interface.js';
import { sources, vacancies } from '../schema/index.js';
import { openTestDatabase, truncateTables } from '../testing/test-database.helper.js';

/**
 * The migration that renames the keys of `vacancy_data` to snake_case
 */
const MIGRATION_URL = new URL('../../migrations/0010_rename-vacancy-data-keys-to-snake-case.sql', import.meta.url);

/**
 * An extraction as the code stored it before the migration
 */
const CAMEL_CASE = {
  title: 'Backend Developer',
  company: 'Northwind',
  level: 'senior',
  country: 'IL',
  city: 'Haifa',
  workMode: 'hybrid',
  requiredLanguages: [
    { key: 'typescript', name: 'TypeScript', isUnknown: false },
    { key: 'go', name: 'Go', isUnknown: false }
  ],
  preferredLanguages: [],
  frameworks: [{ key: 'acme-orm', name: 'Acme ORM', isUnknown: true }],
  yearsRequired: 5,
  hebrew: 'none',
  summary: 'Builds the services of a fictional shop.',
  model: 'claude-haiku-5-5'
};

/**
 * The same extraction after the migration
 */
const SNAKE_CASE = {
  title: 'Backend Developer',
  company: 'Northwind',
  level: 'senior',
  country: 'IL',
  city: 'Haifa',
  work_mode: 'hybrid',
  required_languages: [
    { key: 'typescript', name: 'TypeScript', is_unknown: false },
    { key: 'go', name: 'Go', is_unknown: false }
  ],
  preferred_languages: [],
  frameworks: [{ key: 'acme-orm', name: 'Acme ORM', is_unknown: true }],
  years_required: 5,
  hebrew: 'none',
  summary: 'Builds the services of a fictional shop.',
  model: 'claude-haiku-5-5'
};

/**
 * The statements of the migration, in their order
 *
 * @returns {Promise<string[]>}
 */
async function migrationStatements(): Promise<string[]> {
  const migration = await readFile(MIGRATION_URL, 'utf8');

  return migration
    .split('--> statement-breakpoint')
    .map(statement => statement.trim())
    .filter(Boolean);
}

describe('migration 0010 — the keys of vacancy_data in snake_case (e2e)', () => {
  let connection: IDatabaseConnection;
  let sourceId: number;

  beforeAll(() => {
    connection = openTestDatabase(parseDBEnv(process.env).DATABASE_URL_TEST);
  });

  beforeEach(async () => {
    await truncateTables(connection.db, [sources]);

    const [source] = await connection.db
      .insert(sources)
      .values({
        source_name: 'Northwind',
        source_url: 'https://careers.example.com/vacancy-data',
        source_fetch_mode: SourceFetchModeEnum.HTML,
        source_status: SourceStatusEnum.OK
      })
      .returning();

    sourceId = source?.source_id ?? 0;
  });

  afterAll(async () => {
    await connection.pool.end();
  });

  /**
   * A vacancy of the fixture source with the given extraction
   *
   * @param {string} key
   * @param {Record<string, unknown> | null} data
   *
   * @returns {Promise<number>}
   */
  async function vacancy(key: string, data: Record<string, unknown> | null): Promise<number> {
    const [row] = await connection.db
      .insert(vacancies)
      .values({
        source_id: sourceId,
        vacancy_url: `https://careers.example.com/jobs/${key}`,
        vacancy_title: 'Backend Developer',
        vacancy_company: 'Northwind',
        vacancy_dedup_key: `northwind|backend developer ${key}`,
        vacancy_stage: data ? VacancyStageEnum.EXTRACTED : VacancyStageEnum.LISTED,
        vacancy_data: data,
        dt_update: data ? new Date('2026-11-20T10:00:00Z') : null
      })
      .returning();

    return row?.vacancy_id ?? 0;
  }

  /**
   * Run every statement of the migration
   *
   * @returns {Promise<void>}
   */
  async function migrate(): Promise<void> {
    for (const statement of await migrationStatements()) {
      await connection.db.execute(sql.raw(statement));
    }
  }

  it('renames the keys of an extraction and of each skill, the order of the skills and every value kept', async () => {
    const id = await vacancy('camel', CAMEL_CASE);

    await migrate();

    const [row] = await connection.db
      .select({ data: vacancies.vacancy_data, updatedAt: vacancies.dt_update })
      .from(vacancies)
      .where(eq(vacancies.vacancy_id, id));

    expect(row?.data).toEqual(SNAKE_CASE);
    expect(row?.updatedAt).toEqual(new Date('2026-11-20T10:00:00Z'));
  });

  it('leaves an extraction already in snake_case and a vacancy without one as they are, and runs twice the same', async () => {
    await vacancy('snake', SNAKE_CASE);
    await vacancy('none', null);
    await vacancy('camel', CAMEL_CASE);

    await migrate();
    await migrate();

    const rows = await connection.db
      .select({ url: vacancies.vacancy_url, data: vacancies.vacancy_data })
      .from(vacancies)
      .orderBy(asc(vacancies.vacancy_url));

    expect(rows).toEqual([
      { url: 'https://careers.example.com/jobs/camel', data: SNAKE_CASE },
      { url: 'https://careers.example.com/jobs/none', data: null },
      { url: 'https://careers.example.com/jobs/snake', data: SNAKE_CASE }
    ]);
  });

  it('switches the trigger of dt_update back on', async () => {
    await migrate();

    const [trigger] = (
      await connection.db.execute<{ enabled: string }>(
        sql`select tgenabled as enabled from pg_trigger where tgname = 'vacancies_set_dt_update'`
      )
    ).rows;

    expect(trigger?.enabled).toBe('O');
  });
});
