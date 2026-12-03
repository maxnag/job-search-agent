import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { truncateTables, viewedRecords } from '@job-agent/db';
import { ViewedKindEnum } from '@job-agent/shared';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { ViewedRecordRepository } from './viewed-record.repository.js';

describe('ViewedRecordRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: ViewedRecordRepository;
  let database: DatabaseService;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [ViewedRecordRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(ViewedRecordRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, [viewedRecords]);
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  it('keeps one row per record with the time it was first opened, and one key of two kinds apart', async () => {
    await repository.create(ViewedKindEnum.VACANCY, '7');
    const [first] = await database.db.select().from(viewedRecords);

    await repository.create(ViewedKindEnum.VACANCY, '7');
    await repository.create(ViewedKindEnum.SOURCE, '7');
    const rows = await database.db.select().from(viewedRecords).orderBy(viewedRecords.viewed_record_id);

    expect(rows.map(row => row.viewed_record_kind)).toEqual([ViewedKindEnum.VACANCY, ViewedKindEnum.SOURCE]);
    expect(rows[0]?.viewed_record_viewed_at).toEqual(first?.viewed_record_viewed_at);
  });
});
