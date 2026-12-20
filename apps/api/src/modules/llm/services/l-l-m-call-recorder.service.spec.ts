import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LLMCallOutcomeEnum, LLMProviderEnum, LLMStepEnum } from '@job-agent/shared';

import { RequestContextService } from '../../logging/services/request-context.service.js';
import { PipelineMetrics } from '../../metrics/services/pipeline.metrics.js';
import { LLMCallRepository } from '../repositories/l-l-m-call.repository.js';
import { LLMCallRecorderService } from './l-l-m-call-recorder.service.js';
import { LLMPriceService } from './l-l-m-price.service.js';

const REQUEST_ID = '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d';
const TARGET = { provider: LLMProviderEnum.ANTHROPIC, model: 'claude-haiku-5-5', step: LLMStepEnum.EXTRACT };
const USAGE = { inputTokens: 5000, outputTokens: 1000, cacheReadTokens: 0, cacheWriteTokens: 0 };

describe('LLMCallRecorderService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: LLMCallRecorderService;
  let calls: DeepMocked<LLMCallRepository>;
  let prices: DeepMocked<LLMPriceService>;
  let metrics: DeepMocked<PipelineMetrics>;
  let warn: MockInstance<Logger['warn']>;

  /**
   * Build the service; a command has no metrics
   *
   * @param {boolean} withMetrics
   *
   * @returns {Promise<void>}
   */
  async function compile(withMetrics: boolean): Promise<void> {
    moduleFixture = await Test.createTestingModule({
      providers: [
        LLMCallRecorderService,
        { provide: LLMCallRepository, useValue: calls },
        { provide: LLMPriceService, useValue: prices },
        { provide: RequestContextService, useValue: { currentRequestId: () => REQUEST_ID } },
        ...(withMetrics ? [{ provide: PipelineMetrics, useValue: metrics }] : [])
      ]
    }).compile();
    subjectUnderTest = moduleFixture.get(LLMCallRecorderService);
  }

  /**
   * A call that gets an answer, then fails with the given message
   *
   * @param {string} message
   *
   * @returns {Promise<void>}
   */
  async function failAfterAnswer(message: string): Promise<void> {
    const call = subjectUnderTest.measure(TARGET, async report => {
      report(USAGE);

      return Promise.reject(new Error(message));
    });

    await expect(call).rejects.toThrow(message);
  }

  beforeEach(async () => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    calls = createMock<LLMCallRepository>();
    prices = createMock<LLMPriceService>();
    metrics = createMock<PipelineMetrics>();
    calls.create.mockResolvedValue();
    prices.costUSD.mockResolvedValue(0.001);
    await compile(true);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('returns the answer, stores and counts the call with its tokens, price and chain', async () => {
    const answer = await subjectUnderTest.measure(TARGET, async report => {
      report(USAGE);

      return Promise.resolve('answer');
    });
    const call = {
      ...TARGET,
      outcome: LLMCallOutcomeEnum.OK,
      usage: USAGE,
      costUSD: 0.001,
      durationMs: expect.any(Number) as number,
      requestId: REQUEST_ID
    };

    expect(answer).toBe('answer');
    expect(calls.create).toHaveBeenCalledExactlyOnceWith(call);
    expect(metrics.recordLLMCall).toHaveBeenCalledExactlyOnceWith(call);
  });

  it.each([
    ['LLM_OUTPUT_TRUNCATED: extract answer reached max_tokens 50', LLMCallOutcomeEnum.TRUNCATED],
    ['LLM_OUTPUT_SCHEMA_INVALID: the answer is not JSON', LLMCallOutcomeEnum.SCHEMA_INVALID],
    ['Request timed out.', LLMCallOutcomeEnum.FAILED]
  ])('throws %j on and keeps the tokens that were paid for', async (message, outcome) => {
    await failAfterAnswer(message);

    expect(calls.create).toHaveBeenCalledWith(expect.objectContaining({ outcome, usage: USAGE, costUSD: 0.001 }));
  });

  it('records a call without an answer with neither tokens nor a price', async () => {
    await expect(subjectUnderTest.measure(TARGET, async () => Promise.reject(new Error('ECONNREFUSED')))).rejects.toThrow('ECONNREFUSED');

    expect(prices.costUSD).not.toHaveBeenCalled();
    expect(calls.create).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: LLMCallOutcomeEnum.FAILED, usage: undefined, costUSD: undefined })
    );
  });

  it('gives the answer even when the call can be neither priced nor stored', async () => {
    prices.costUSD.mockRejectedValue(new Error('no table'));
    calls.create.mockRejectedValue(new Error('no table'));

    const answer = subjectUnderTest.measure(TARGET, async report => {
      report(USAGE);

      return Promise.resolve('answer');
    });

    await expect(answer).resolves.toBe('answer');
    expect(warn.mock.calls.map(([line]) => (line as { message: string }).message)).toEqual([
      'LLM call not priced',
      'LLM call not recorded'
    ]);
  });

  it('stores the call in a process without metrics', async () => {
    await moduleFixture.close();
    await compile(false);

    await expect(subjectUnderTest.measure(TARGET, async () => Promise.resolve('answer'))).resolves.toBe('answer');
    expect(calls.create).toHaveBeenCalledOnce();
  });
});
