import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { SourceFetchModeEnum, SourceStatusEnum } from '@job-agent/shared';

import { createDatabaseListener } from '../client.js';
import { parseDBEnv } from '../env/db-env.schema.js';
import type { IDatabaseConnection } from '../interfaces/database-connection.interface.js';
import type { DatabaseListener } from '../interfaces/database-listener.interface.js';
import { sources } from '../schema/index.js';
import { assertTestDatabaseURL, openTestDatabase, truncateTables } from '../testing/test-database.helper.js';

/**
 * How long a notification may take after the commit
 *
 * @type {number}
 */
const DELIVERY_MS = 300;

/**
 * A source row of the fixture
 *
 * @param {string} path
 *
 * @returns {typeof sources.$inferInsert}
 */
const source = (path: string): typeof sources.$inferInsert => ({
  source_name: 'Northwind',
  source_url: `https://careers.example.com/${path}`,
  source_fetch_mode: SourceFetchModeEnum.HTML,
  source_status: SourceStatusEnum.OK
});

describe('migration 0016 — data changes told to the web (e2e)', () => {
  let connection: IDatabaseConnection;
  let listener: DatabaseListener;
  let payloads: string[];

  /**
   * Wait until the notifications of the last commit arrive
   *
   * @returns {Promise<void>}
   */
  const delivered = (): Promise<void> => new Promise(resolve => setTimeout(resolve, DELIVERY_MS));

  beforeAll(async () => {
    const url = parseDBEnv(process.env).DATABASE_URL_TEST;

    connection = openTestDatabase(url);
    listener = createDatabaseListener({ url: assertTestDatabaseURL(url), connectionTimeoutMs: 5000 });
    listener.on('notification', notification => payloads.push(notification.payload ?? ''));
    await listener.connect();
    await listener.query('LISTEN ui_changes');
  });

  beforeEach(async () => {
    await truncateTables(connection.db, [sources]);
    await delivered();
    payloads = [];
  });

  afterAll(async () => {
    await listener.end();
    await connection.pool.end();
  });

  it("tells the topic of the table and the owner's scope", async () => {
    await connection.db.insert(sources).values(source('one'));
    await delivered();

    expect(payloads.map(payload => JSON.parse(payload) as unknown)).toEqual([{ scope: 'owner', topic: 'sources' }]);
  });

  it('tells a statement of many rows once', async () => {
    await connection.db.insert(sources).values([source('one'), source('two'), source('three')]);
    await delivered();

    expect(payloads).toHaveLength(1);
  });

  it('tells a transaction of several statements on one table once, at its commit', async () => {
    await connection.db.transaction(async tx => {
      await tx.insert(sources).values(source('one'));
      await tx.update(sources).set({ source_name: 'Contoso' }).where(eq(sources.source_url, 'https://careers.example.com/one'));
      await tx.execute(sql`SELECT pg_sleep(0.4)`);

      expect(payloads).toEqual([]);
    });
    await delivered();

    expect(payloads).toHaveLength(1);
  });

  it('tells nothing of a transaction rolled back', async () => {
    await connection.db
      .transaction(async tx => {
        await tx.insert(sources).values(source('one'));
        tx.rollback();
      })
      .catch(() => undefined);
    await delivered();

    expect(payloads).toEqual([]);
  });

  it('tells an update of no rows too — the statement ran', async () => {
    await connection.db.update(sources).set({ source_name: 'Contoso' }).where(eq(sources.source_id, -1));
    await delivered();

    expect(payloads).toHaveLength(1);
  });
});
