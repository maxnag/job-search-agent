import { readFile } from 'node:fs/promises';

import { asc, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { SourceFetchModeEnum, SourceStatusEnum, VacancyActionKindEnum, VacancyStageEnum } from '@job-agent/shared';

import { parseDBEnv } from '../env/db-env.schema.js';
import type { IDatabaseConnection } from '../interfaces/database-connection.interface.js';
import { applicationEvents, applications, sources, vacancies, vacancyActions } from '../schema/index.js';
import { openTestDatabase, truncateTables } from '../testing/test-database.helper.js';

/**
 * The migration that creates the applications and fills them from the choices made before
 */
const MIGRATION_URL = new URL('../../migrations/0008_applications.sql', import.meta.url);

/**
 * The statements of the migration that fill the new tables — its `INSERT`s, in their order
 *
 * @returns {Promise<string[]>}
 */
async function backfillStatements(): Promise<string[]> {
  const migration = await readFile(MIGRATION_URL, 'utf8');

  return migration
    .split('--> statement-breakpoint')
    .map(statement => statement.trim())
    .filter(statement => statement.startsWith('INSERT'));
}

describe('migration 0008 — the applications of the choices made before (e2e)', () => {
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
        source_url: 'https://careers.example.com/backfill',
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
   * A vacancy of the fixture source
   *
   * @param {string} key
   *
   * @returns {Promise<number>}
   */
  async function vacancy(key: string): Promise<number> {
    const [row] = await connection.db
      .insert(vacancies)
      .values({
        source_id: sourceId,
        vacancy_url: `https://careers.example.com/jobs/${key}`,
        vacancy_title: 'Backend Developer',
        vacancy_company: 'Northwind',
        vacancy_dedup_key: `northwind|backend developer ${key}`,
        vacancy_stage: VacancyStageEnum.EXTRACTED
      })
      .returning();

    return row?.vacancy_id ?? 0;
  }

  /**
   * A choice stored at the given moment
   *
   * @param {number} vacancyId
   * @param {VacancyActionKindEnum} kind
   * @param {string} at
   *
   * @returns {Promise<void>}
   */
  async function choice(vacancyId: number, kind: VacancyActionKindEnum, at: string): Promise<void> {
    await connection.db.insert(vacancyActions).values({ vacancy_id: vacancyId, vacancy_action_kind: kind, dt_create: new Date(at) });
  }

  it('opens one application per applied vacancy at its first applied, with one applied event of that day', async () => {
    const twice = await vacancy('twice');
    const once = await vacancy('once');
    const never = await vacancy('never');

    await choice(twice, VacancyActionKindEnum.APPLIED, '2026-11-10T10:00:00Z');
    await choice(twice, VacancyActionKindEnum.SKIPPED, '2026-11-11T10:00:00Z');
    await choice(twice, VacancyActionKindEnum.APPLIED, '2026-11-12T10:00:00Z');
    await choice(once, VacancyActionKindEnum.APPLIED, '2026-11-20T10:00:00Z');
    await choice(never, VacancyActionKindEnum.INTERESTED, '2026-11-20T10:00:00Z');

    for (const statement of await backfillStatements()) {
      await connection.db.execute(sql.raw(statement));
    }

    const opened = await connection.db
      .select({
        vacancyId: applications.vacancy_id,
        status: applications.application_status,
        channel: applications.application_channel,
        appliedAt: applications.application_applied_at,
        statusAt: applications.application_status_at
      })
      .from(applications)
      .orderBy(asc(applications.vacancy_id));
    const events = await connection.db
      .select({ status: applicationEvents.application_event_status, at: applicationEvents.application_event_at })
      .from(applicationEvents)
      .orderBy(asc(applicationEvents.application_event_at));

    expect(opened).toEqual([
      { vacancyId: twice, status: 'applied', channel: null, appliedAt: new Date('2026-11-10T10:00:00Z'), statusAt: '2026-11-10' },
      { vacancyId: once, status: 'applied', channel: null, appliedAt: new Date('2026-11-20T10:00:00Z'), statusAt: '2026-11-20' }
    ]);
    expect(events).toEqual([
      { status: 'applied', at: '2026-11-10' },
      { status: 'applied', at: '2026-11-20' }
    ]);
  });

  it('opens nothing when nobody applied', async () => {
    await choice(await vacancy('never'), VacancyActionKindEnum.INTERESTED, '2026-11-20T10:00:00Z');

    for (const statement of await backfillStatements()) {
      await connection.db.execute(sql.raw(statement));
    }

    await expect(connection.db.select().from(applications)).resolves.toEqual([]);
  });
});
