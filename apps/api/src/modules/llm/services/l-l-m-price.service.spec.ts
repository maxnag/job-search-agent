import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LLMProviderEnum } from '@job-agent/shared';

import { LLMPriceRepository } from '../repositories/l-l-m-price.repository.js';
import { LLMPriceService } from './l-l-m-price.service.js';

const USAGE = { inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
const TARGET = { provider: LLMProviderEnum.ANTHROPIC, model: 'claude-haiku-5-5' };

describe('LLMPriceService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: LLMPriceService;
  let prices: DeepMocked<LLMPriceRepository>;
  let warn: MockInstance<Logger['warn']>;

  /**
   * Prices stored per model, by the price of the input
   *
   * @param {Record<string, number>} inputs
   *
   * @returns {void}
   */
  function store(inputs: Record<string, number>): void {
    prices.findTiers.mockImplementation(async (_provider, model) => {
      const input = inputs[model];

      return Promise.resolve(input === undefined ? [] : [{ maxRequestTokens: null, input, output: 0, cacheRead: 0, cacheWrite: 0 }]);
    });
  }

  beforeEach(async () => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    prices = createMock<LLMPriceRepository>();
    moduleFixture = await Test.createTestingModule({
      providers: [LLMPriceService, { provide: LLMPriceRepository, useValue: prices }]
    }).compile();
    subjectUnderTest = moduleFixture.get(LLMPriceService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('prefers the price of the model to the one for any model of the provider', async () => {
    store({ 'claude-haiku-5-5': 2, '*': 9 });

    await expect(subjectUnderTest.costUSD(TARGET, USAGE)).resolves.toBe(2);
  });

  it('falls back to the price for any model', async () => {
    store({ '*': 0 });

    await expect(subjectUnderTest.costUSD({ provider: LLMProviderEnum.OLLAMA, model: 'qwen3.8:27b-mlx' }, USAGE)).resolves.toBe(0);
    expect(prices.findTiers).toHaveBeenLastCalledWith(LLMProviderEnum.OLLAMA, '*');
  });

  it('names a model without a price once, and prices it as soon as the row appears', async () => {
    store({});

    await expect(subjectUnderTest.costUSD(TARGET, USAGE)).resolves.toBeUndefined();
    await expect(subjectUnderTest.costUSD(TARGET, USAGE)).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledExactlyOnceWith({
      message: 'No price in llm_prices, the calls are recorded without a cost',
      ...TARGET
    });

    store({ 'claude-haiku-5-5': 2 });

    await expect(subjectUnderTest.costUSD(TARGET, USAGE)).resolves.toBe(2);
  });
});
