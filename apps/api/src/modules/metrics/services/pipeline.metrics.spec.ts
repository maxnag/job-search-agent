import { createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Counter, Histogram, Meter } from '@opentelemetry/api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { JobMailKindEnum, LLMCallOutcomeEnum, LLMProviderEnum, LLMStepEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { MetricsService } from './metrics.service.js';
import { PipelineMetrics } from './pipeline.metrics.js';

const CALL = {
  provider: LLMProviderEnum.ANTHROPIC,
  model: 'claude-haiku-5-5',
  step: LLMStepEnum.EXTRACT,
  outcome: LLMCallOutcomeEnum.OK,
  durationMs: 2500
};
const LABELS = { step: 'extract', model: 'claude-haiku-5-5' };

describe('PipelineMetrics (unit)', () => {
  const recorded = vi.fn();
  let moduleFixture: TestingModule;
  let subjectUnderTest: PipelineMetrics;

  beforeEach(async () => {
    const meter = createMock<Meter>({
      createCounter: (name: string) => createMock<Counter>({ add: (value, labels) => void recorded(name, value, labels) }),
      createHistogram: (name: string) => createMock<Histogram>({ record: (value, labels) => void recorded(name, value, labels) })
    });

    moduleFixture = await Test.createTestingModule({
      providers: [PipelineMetrics, { provide: MetricsService, useValue: { meter } }]
    }).compile();
    subjectUnderTest = moduleFixture.get(PipelineMetrics);
  });

  afterEach(async () => {
    recorded.mockClear();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('starts the counters with known labels at zero', () => {
    expect(recorded.mock.calls.every(([, value]) => value === 0)).toBe(true);
    expect(recorded).toHaveBeenCalledWith('job_agent.llm.calls', 0, { step: 'extract', outcome: 'failed' });
    expect(recorded).toHaveBeenCalledWith('job_agent.crawler.pages', 0, { mode: 'rendered', outcome: 'SOURCE_BLOCKED' });
    expect(recorded).toHaveBeenCalledWith('job_agent.telegram.messages', 0, { outcome: 'failed' });
  });

  it('counts a call with its tokens, its price and the size of its request', () => {
    recorded.mockClear();

    subjectUnderTest.recordLLMCall({
      ...CALL,
      usage: { inputTokens: 100, outputTokens: 20, cacheReadTokens: 30, cacheWriteTokens: 5 },
      costUSD: 0.002
    });

    expect(recorded.mock.calls).toEqual([
      ['job_agent.llm.calls', 1, { step: 'extract', outcome: 'ok' }],
      ['job_agent.llm.duration', 2.5, LABELS],
      ['job_agent.llm.request_tokens', 135, LABELS],
      ['job_agent.llm.tokens', 100, { ...LABELS, kind: 'input' }],
      ['job_agent.llm.tokens', 20, { ...LABELS, kind: 'output' }],
      ['job_agent.llm.tokens', 30, { ...LABELS, kind: 'cache_read' }],
      ['job_agent.llm.tokens', 5, { ...LABELS, kind: 'cache_write' }],
      ['job_agent.llm.cost_usd', 0.002, LABELS]
    ]);
  });

  it('counts a call without an answer by its outcome and duration only', () => {
    recorded.mockClear();

    subjectUnderTest.recordLLMCall({ ...CALL, outcome: LLMCallOutcomeEnum.FAILED });

    expect(recorded.mock.calls.map(([name]) => name as string)).toEqual(['job_agent.llm.calls', 'job_agent.llm.duration']);
  });

  it.each([
    ['ok', { failed: false, durationMs: 500 }],
    ['SOURCE_BLOCKED', { failed: true, errorCode: CrawlErrorCodeEnum.SOURCE_BLOCKED, durationMs: 500 }],
    ['failed', { failed: true, durationMs: 500 }]
  ])('counts a page as %s with its duration', (outcome, page) => {
    recorded.mockClear();

    subjectUnderTest.recordPage({ mode: SourceFetchModeEnum.HTML, ...page });

    expect(recorded.mock.calls).toEqual([
      ['job_agent.crawler.pages', 1, { mode: 'html', outcome }],
      ['job_agent.crawler.page_duration', 0.5, { mode: 'html' }]
    ]);
  });

  it('gives a page no request was made for no duration', () => {
    recorded.mockClear();

    subjectUnderTest.recordPage({ mode: SourceFetchModeEnum.HTML, failed: true, errorCode: CrawlErrorCodeEnum.ROBOTS_DISALLOWED });

    expect(recorded).toHaveBeenCalledOnce();
  });

  it('counts e-mails by kind and Telegram messages by outcome', () => {
    recorded.mockClear();

    subjectUnderTest.recordMail(JobMailKindEnum.JOB_ALERT);
    subjectUnderTest.recordTelegramMessage(true);
    subjectUnderTest.recordTelegramMessage(false);

    expect(recorded.mock.calls).toEqual([
      ['job_agent.mail.messages', 1, { kind: 'job_alert' }],
      ['job_agent.telegram.messages', 1, { outcome: 'ok' }],
      ['job_agent.telegram.messages', 1, { outcome: 'failed' }]
    ]);
  });
});
