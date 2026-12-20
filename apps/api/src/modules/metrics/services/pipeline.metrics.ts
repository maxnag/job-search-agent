import { Injectable } from '@nestjs/common';
import type { Counter, Histogram } from '@opentelemetry/api';

import { JobMailKindEnum, LLMCallOutcomeEnum, LLMStepEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import type { ILLMCall } from '../../llm/interfaces/l-l-m-call.interface.js';
import type { IPageFetchRecord } from '../interfaces/page-fetch-record.interface.js';
import { MetricsService } from './metrics.service.js';

/**
 * Outcome of an operation that succeeded
 *
 * @type {string}
 */
const OK = 'ok';

/**
 * Outcome of an operation that failed for a reason without a code
 *
 * @type {string}
 */
const FAILED = 'failed';

/**
 * Upper bounds of the duration buckets of an LLM call in seconds
 *
 * @type {number[]}
 */
const LLM_BUCKETS = [0.5, 1, 2.5, 5, 10, 20, 30, 60, 120, 300];

/**
 * Upper bounds of the buckets of the size of a request in tokens; 100 000 is where Haiku 5.5 gets five times dearer
 *
 * @type {number[]}
 */
const REQUEST_TOKENS_BUCKETS = [1000, 2500, 5000, 10_000, 25_000, 50_000, 75_000, 100_000, 200_000, 500_000];

/**
 * Upper bounds of the duration buckets of a page in seconds
 *
 * @type {number[]}
 */
const PAGE_BUCKETS = [0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60];

/**
 * Milliseconds in a second — the unit of time in Prometheus
 *
 * @type {number}
 */
const SECOND_MS = 1000;

/**
 * Counters of the pipeline outside the queues: calls of the LLM, pages of the crawler, e-mails and Telegram messages. A
 * service takes it as an optional dependency: only the API has it
 */
@Injectable()
export class PipelineMetrics {
  /**
   * Calls of the LLM by step and outcome
   *
   * @var {Counter}
   */
  private readonly llmCalls: Counter;

  /**
   * Tokens of the LLM by step, model and kind
   *
   * @var {Counter}
   */
  private readonly llmTokens: Counter;

  /**
   * Price of the calls in USD by step and model
   *
   * @var {Counter}
   */
  private readonly llmCost: Counter;

  /**
   * Duration of a call by step and model
   *
   * @var {Histogram}
   */
  private readonly llmDuration: Histogram;

  /**
   * Size of a request in tokens by step and model, the tokens of the cache included
   *
   * @var {Histogram}
   */
  private readonly llmRequestTokens: Histogram;

  /**
   * Pages by fetch mode and outcome
   *
   * @var {Counter}
   */
  private readonly pages: Counter;

  /**
   * Duration of a page by fetch mode, the polite pause left out
   *
   * @var {Histogram}
   */
  private readonly pageDuration: Histogram;

  /**
   * New e-mails by kind
   *
   * @var {Counter}
   */
  private readonly mails: Counter;

  /**
   * Telegram messages by outcome
   *
   * @var {Counter}
   */
  private readonly telegramMessages: Counter;

  /**
   * @param {MetricsService} metricsService
   */
  constructor(metricsService: MetricsService) {
    const { meter } = metricsService;

    this.llmCalls = meter.createCounter('job_agent.llm.calls', { description: 'Calls of the LLM' });
    this.llmTokens = meter.createCounter('job_agent.llm.tokens', { description: 'Tokens of the LLM' });
    this.llmCost = meter.createCounter('job_agent.llm.cost_usd', { description: 'Price of the calls of the LLM in USD' });
    this.llmDuration = meter.createHistogram('job_agent.llm.duration', {
      description: 'Duration of a call of the LLM',
      unit: 's',
      advice: { explicitBucketBoundaries: LLM_BUCKETS }
    });
    this.llmRequestTokens = meter.createHistogram('job_agent.llm.request_tokens', {
      description: 'Size of a request to the LLM in tokens',
      advice: { explicitBucketBoundaries: REQUEST_TOKENS_BUCKETS }
    });
    this.pages = meter.createCounter('job_agent.crawler.pages', { description: 'Pages asked for by the crawler' });
    this.pageDuration = meter.createHistogram('job_agent.crawler.page_duration', {
      description: 'Duration of a request of the crawler, its polite pause left out',
      unit: 's',
      advice: { explicitBucketBoundaries: PAGE_BUCKETS }
    });
    this.mails = meter.createCounter('job_agent.mail.messages', { description: 'New e-mails by kind' });
    this.telegramMessages = meter.createCounter('job_agent.telegram.messages', { description: 'Messages to Telegram' });

    this.startAtZero();
  }

  /**
   * Count a call of the LLM, its tokens and price
   *
   * @param {ILLMCall} call
   *
   * @returns {void}
   */
  recordLLMCall(call: ILLMCall): void {
    const { step, model, usage } = call;

    this.llmCalls.add(1, { step, outcome: call.outcome });
    this.llmDuration.record(call.durationMs / SECOND_MS, { step, model });

    if (usage !== undefined) {
      this.llmRequestTokens.record(usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens, { step, model });
      this.llmTokens.add(usage.inputTokens, { step, model, kind: 'input' });
      this.llmTokens.add(usage.outputTokens, { step, model, kind: 'output' });
      this.llmTokens.add(usage.cacheReadTokens, { step, model, kind: 'cache_read' });
      this.llmTokens.add(usage.cacheWriteTokens, { step, model, kind: 'cache_write' });
    }

    if (call.costUSD !== undefined) {
      this.llmCost.add(call.costUSD, { step, model });
    }
  }

  /**
   * Count a page the crawler asked for; one refused before any request has no duration
   *
   * @param {IPageFetchRecord} page
   *
   * @returns {void}
   */
  recordPage(page: IPageFetchRecord): void {
    this.pages.add(1, { mode: page.mode, outcome: page.errorCode ?? (page.failed ? FAILED : OK) });

    if (page.durationMs !== undefined) {
      this.pageDuration.record(page.durationMs / SECOND_MS, { mode: page.mode });
    }
  }

  /**
   * Count a new e-mail
   *
   * @param {JobMailKindEnum} kind
   *
   * @returns {void}
   */
  recordMail(kind: JobMailKindEnum): void {
    this.mails.add(1, { kind });
  }

  /**
   * Count a message to Telegram
   *
   * @param {boolean} sent
   *
   * @returns {void}
   */
  recordTelegramMessage(sent: boolean): void {
    this.telegramMessages.add(1, { outcome: sent ? OK : FAILED });
  }

  /**
   * Start the counters whose labels are known in advance at zero, so a chart shows "none" and not "unknown"
   *
   * @returns {void}
   */
  private startAtZero(): void {
    for (const step of Object.values(LLMStepEnum)) {
      Object.values(LLMCallOutcomeEnum).forEach(outcome => {
        this.llmCalls.add(0, { step, outcome });
      });
    }

    for (const mode of [SourceFetchModeEnum.HTML, SourceFetchModeEnum.RENDERED]) {
      [OK, ...Object.values(CrawlErrorCodeEnum)].forEach(outcome => {
        this.pages.add(0, { mode, outcome });
      });
    }

    Object.values(JobMailKindEnum).forEach(kind => {
      this.mails.add(0, { kind });
    });
    [OK, FAILED].forEach(outcome => {
      this.telegramMessages.add(0, { outcome });
    });
  }
}
