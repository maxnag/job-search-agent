import { Test, type TestingModule } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { SlowQueryRepository } from './slow-query.repository.js';

describe('SlowQueryRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: SlowQueryRepository;
  let database: DatabaseService;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [SlowQueryRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(SlowQueryRepository);
    database = moduleFixture.get(DatabaseService);
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  it('names the slowest statements first, without their values and without commands', async () => {
    await database.db.execute(sql`select pg_sleep(0.05), 'secret-value' as probe`);
    await database.db.execute(sql`set application_name = 'slow-query-probe'`);

    const rows = await repository.findSlowest(1000, 0);
    const probe = rows.find(({ query }) => query.includes('pg_sleep') && query.includes('probe'));

    expect(probe?.meanMs).toBeGreaterThanOrEqual(50);
    expect(probe?.calls).toBeGreaterThanOrEqual(1);
    expect(rows.some(({ query }) => query.includes('secret-value') || query.startsWith('set '))).toBe(false);
    expect(rows.map(({ meanMs }) => meanMs)).toEqual(rows.map(({ meanMs }) => meanMs).sort((left, right) => right - left));
  });

  it('leaves out the statements that are not slower than the limit', async () => {
    await database.db.execute(sql`select pg_sleep(0.05), 'limit' as limit_probe`);

    const slow = await repository.findSlowest(1000, 40);

    expect(slow.some(({ query }) => query.includes('limit_probe'))).toBe(true);
    expect(slow.every(({ meanMs }) => meanMs > 40)).toBe(true);
    await expect(repository.findSlowest(1000, 3_600_000)).resolves.toEqual([]);
  });

  it('gives no more than asked for, and since when they are counted', async () => {
    await expect(repository.findSlowest(1, 0)).resolves.toHaveLength(1);
    expect((await repository.findStart()).getTime()).toBeLessThan(Date.now());
  });
});
