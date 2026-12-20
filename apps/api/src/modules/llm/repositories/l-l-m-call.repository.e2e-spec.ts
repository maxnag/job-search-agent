import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { llmCalls, truncateTables } from '@job-agent/db';
import { LLMCallOutcomeEnum, LLMProviderEnum, LLMStepEnum } from '@job-agent/shared';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { LLMCallRepository } from './l-l-m-call.repository.js';

const CALL = { provider: LLMProviderEnum.ANTHROPIC, model: 'claude-haiku-5-5', step: LLMStepEnum.EXTRACT, durationMs: 1200 };

describe('LLMCallRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: LLMCallRepository;
  let database: DatabaseService;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [LLMCallRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(LLMCallRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, [llmCalls]);
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  it('keeps the price of the smallest call exact', async () => {
    const usage = { inputTokens: 1, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

    await repository.create({ ...CALL, outcome: LLMCallOutcomeEnum.OK, usage, costUSD: 0.0000001, requestId: 'chain' });

    const [row] = await database.db.select().from(llmCalls);

    expect(row).toMatchObject({ llm_call_input_tokens: 1, llm_call_cost_usd: 0.0000001, llm_call_request_id: 'chain' });
  });

  it('leaves the tokens and the price of a call without an answer empty', async () => {
    await repository.create({ ...CALL, outcome: LLMCallOutcomeEnum.FAILED });

    const [row] = await database.db.select().from(llmCalls);

    expect(row).toMatchObject({ llm_call_outcome: 'failed', llm_call_input_tokens: null, llm_call_cost_usd: null });
  });
});
