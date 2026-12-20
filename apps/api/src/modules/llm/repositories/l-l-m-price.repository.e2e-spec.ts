import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { llmPrices, truncateTables } from '@job-agent/db';
import { LLMProviderEnum } from '@job-agent/shared';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { LLMPriceRepository } from './l-l-m-price.repository.js';

/**
 * A row of a model with the given limit and price of the input
 *
 * @param {number | null} limit
 * @param {number} input
 *
 * @returns {typeof llmPrices.$inferInsert}
 */
function tier(limit: number | null, input: number): typeof llmPrices.$inferInsert {
  return {
    llm_price_provider: LLMProviderEnum.ANTHROPIC,
    llm_price_model: 'model',
    llm_price_max_request_tokens: limit,
    llm_price_input: input,
    llm_price_output: 0.5,
    llm_price_cache_read: 0.01,
    llm_price_cache_write: 0.125
  };
}

describe('LLMPriceRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: LLMPriceRepository;
  let database: DatabaseService;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [LLMPriceRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(LLMPriceRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, [llmPrices]);
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  it('gives the tiers as numbers from the smallest request to the one without a limit', async () => {
    await database.db.insert(llmPrices).values([tier(null, 0.5), tier(200_000, 0.2), tier(100_000, 0.1)]);

    const tiers = await repository.findTiers(LLMProviderEnum.ANTHROPIC, 'model');

    expect(tiers.map(({ maxRequestTokens, input }) => [maxRequestTokens, input])).toEqual([
      [100_000, 0.1],
      [200_000, 0.2],
      [null, 0.5]
    ]);
    await expect(repository.findTiers(LLMProviderEnum.OLLAMA, 'model')).resolves.toEqual([]);
  });

  it('refuses a second tier without a limit for one model', async () => {
    await database.db.insert(llmPrices).values(tier(null, 0.5));

    await expect(database.db.insert(llmPrices).values(tier(null, 0.6))).rejects.toThrow();
  });
});
