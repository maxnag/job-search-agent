import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { llmCalls, truncateTables } from '@job-agent/db';
import { LLMCallOutcomeEnum, LLMProviderEnum, LLMStepEnum } from '@job-agent/shared';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { LLMSpendRepository } from './l-l-m-spend.repository.js';

const SINCE = new Date('2026-12-01T00:00:00Z');

/**
 * A call at a moment
 *
 * @param {string} at
 * @param {Partial<typeof llmCalls.$inferInsert>} [changes]
 *
 * @returns {typeof llmCalls.$inferInsert}
 */
function call(at: string, changes: Partial<typeof llmCalls.$inferInsert> = {}): typeof llmCalls.$inferInsert {
  return {
    llm_call_provider: LLMProviderEnum.ANTHROPIC,
    llm_call_model: 'claude-haiku-5-5',
    llm_call_step: LLMStepEnum.EXTRACT,
    llm_call_outcome: LLMCallOutcomeEnum.OK,
    llm_call_input_tokens: 100,
    llm_call_output_tokens: 10,
    llm_call_cost_usd: 0.001,
    llm_call_duration_ms: 1000,
    dt_create: new Date(at),
    ...changes
  };
}

describe('LLMSpendRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: LLMSpendRepository;
  let database: DatabaseService;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [LLMSpendRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(LLMSpendRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, [llmCalls]);
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  it('cuts the days at local midnight and leaves out the calls before the start', async () => {
    await database.db.insert(llmCalls).values([call('2026-11-30T23:59:59Z'), call('2026-12-19T21:59:00Z'), call('2026-12-19T22:01:00Z')]);

    const rows = await repository.findByDay(SINCE, 'Asia/Jerusalem');

    expect(new Map(rows.map(({ day, calls }) => [day, calls]))).toEqual(
      new Map([
        ['2026-12-19', 1],
        ['2026-12-20', 1]
      ])
    );
  });

  it('adds up as numbers, and tells a call without a price from one without an answer', async () => {
    await database.db.insert(llmCalls).values([
      call('2026-12-19T10:00:00Z', { llm_call_cache_read_tokens: 5, llm_call_cache_write_tokens: 2 }),
      call('2026-12-19T10:00:00Z', { llm_call_cost_usd: null }),
      call('2026-12-19T10:00:00Z', {
        llm_call_outcome: LLMCallOutcomeEnum.FAILED,
        llm_call_input_tokens: null,
        llm_call_output_tokens: null,
        llm_call_cost_usd: null
      })
    ]);

    await expect(repository.findByDay(SINCE, 'UTC')).resolves.toEqual([
      {
        day: '2026-12-19',
        step: 'extract',
        model: 'claude-haiku-5-5',
        costUSD: 0.001,
        calls: 3,
        failedCalls: 1,
        unpricedCalls: 1,
        inputTokens: 207,
        outputTokens: 20
      }
    ]);
  });
});
