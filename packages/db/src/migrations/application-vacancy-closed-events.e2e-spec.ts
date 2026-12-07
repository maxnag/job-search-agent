import { readFile } from 'node:fs/promises';

import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ApplicationStatusEnum, SourceFetchModeEnum, SourceStatusEnum, VacancyStageEnum } from '@job-agent/shared';

import { parseDBEnv } from '../env/db-env.schema.js';
import type { IDatabaseConnection } from '../interfaces/database-connection.interface.js';
import { applicationEvents, applications, sources, vacancies } from '../schema/index.js';
import { openTestDatabase, truncateTables } from '../testing/test-database.helper.js';

/**
 * The migration that marks the vacancies closed before in the history of their applications
 */
const MIGRATION_URL = new URL('../../migrations/0017_application-vacancy-closed-events.sql', import.meta.url);

describe('migration 0017 — the closing of a vacancy in the history of its application (e2e)', () => {
  let connection: IDatabaseConnection;
  let sourceId: number;

  /**
   * Run the migration
   *
   * @returns {Promise<void>}
   */
  async function migrate(): Promise<void> {
    await connection.db.execute(sql.raw(await readFile(MIGRATION_URL, 'utf8')));
  }

  /**
   * A vacancy with an application of the given status, closed at the given moment or still open
   *
   * @param {string} key
   * @param {string | null} closedAt
   *
   * @returns {Promise<number>} The application
   */
  async function applied(key: string, closedAt: string | null): Promise<number> {
    const [vacancy] = await connection.db
      .insert(vacancies)
      .values({
        source_id: sourceId,
        vacancy_url: `https://careers.example.com/jobs/${key}`,
        vacancy_title: 'Backend Developer',
        vacancy_company: 'Northwind',
        vacancy_dedup_key: `northwind|backend developer ${key}`,
        vacancy_stage: closedAt === null ? VacancyStageEnum.EXTRACTED : VacancyStageEnum.CLOSED,
        vacancy_closed_at: closedAt === null ? null : new Date(closedAt)
      })
      .returning();
    const [application] = await connection.db
      .insert(applications)
      .values({
        vacancy_id: vacancy?.vacancy_id ?? 0,
        application_status: ApplicationStatusEnum.INTERVIEW,
        application_applied_at: new Date('2026-11-01T10:00:00Z'),
        application_status_at: '2026-11-05'
      })
      .returning();

    return application?.application_id ?? 0;
  }

  /**
   * The history of an application, in the order of writing
   *
   * @param {number} applicationId
   *
   * @returns {Promise<{ status: string; at: string; source: string }[]>}
   */
  async function history(applicationId: number): Promise<{ status: string; at: string; source: string }[]> {
    return connection.db
      .select({
        status: applicationEvents.application_event_status,
        at: applicationEvents.application_event_at,
        source: applicationEvents.application_event_source
      })
      .from(applicationEvents)
      .where(eq(applicationEvents.application_id, applicationId))
      .orderBy(asc(applicationEvents.application_event_id));
  }

  beforeAll(() => {
    connection = openTestDatabase(parseDBEnv(process.env).DATABASE_URL_TEST);
  });

  beforeEach(async () => {
    await truncateTables(connection.db, [sources]);

    const [source] = await connection.db
      .insert(sources)
      .values({
        source_name: 'Northwind',
        source_url: 'https://careers.example.com/closed-events',
        source_fetch_mode: SourceFetchModeEnum.HTML,
        source_status: SourceStatusEnum.OK
      })
      .returning();

    sourceId = source?.source_id ?? 0;
  });

  afterAll(async () => {
    await connection.pool.end();
  });

  it('writes the closing of a closed vacancy on its day, with the status of the application, once', async () => {
    const closed = await applied('closed', '2026-11-15T10:00:00Z');
    const open = await applied('open', null);

    await migrate();
    await migrate();

    expect(await history(closed)).toEqual([{ status: 'interview', at: '2026-11-15', source: 'vacancy_closed' }]);
    expect(await history(open)).toEqual([]);

    const [row] = await connection.db
      .select({ status: applications.application_status, at: applications.application_status_at })
      .from(applications)
      .where(eq(applications.application_id, closed));

    expect(row).toEqual({ status: 'interview', at: '2026-11-05' });
  });
});
