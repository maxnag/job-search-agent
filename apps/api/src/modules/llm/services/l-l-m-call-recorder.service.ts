import { Injectable, Logger, Optional } from '@nestjs/common';

import { LLMCallOutcomeEnum } from '@job-agent/shared';

import { RequestContextService } from '../../logging/services/request-context.service.js';
import { PipelineMetrics } from '../../metrics/services/pipeline.metrics.js';
import type { ILLMCall, ILLMCallTarget, ILLMUsage } from '../interfaces/l-l-m-call.interface.js';
import { LLMCallRepository } from '../repositories/l-l-m-call.repository.js';
import { LLMPriceService } from './l-l-m-price.service.js';

/**
 * Outcome of a call by the code its error starts with; any other error means no answer came
 *
 * @type {Readonly<Record<string, LLMCallOutcomeEnum>>}
 */
const OUTCOME_BY_CODE: Readonly<Record<string, LLMCallOutcomeEnum>> = {
  LLM_OUTPUT_TRUNCATED: LLMCallOutcomeEnum.TRUNCATED,
  LLM_OUTPUT_SCHEMA_INVALID: LLMCallOutcomeEnum.SCHEMA_INVALID
};

/**
 * Outcome of a call that threw
 *
 * @param {unknown} error
 *
 * @returns {LLMCallOutcomeEnum}
 */
function outcomeOf(error: unknown): LLMCallOutcomeEnum {
  const code = error instanceof Error ? (error.message.split(':', 1)[0] ?? '') : '';

  return OUTCOME_BY_CODE[code] ?? LLMCallOutcomeEnum.FAILED;
}

/**
 * Keeps an account of every call of the LLM: a row with its tokens and price, in any process, and the counters of
 * Prometheus in the API
 */
@Injectable()
export class LLMCallRecorderService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(LLMCallRecorderService.name);

  /**
   * @param {LLMCallRepository} llmCallRepository
   * @param {LLMPriceService} llmPriceService
   * @param {RequestContextService} requestContext
   * @param {PipelineMetrics} [pipelineMetrics] Absent in a command and an MCP server
   */
  constructor(
    private readonly llmCallRepository: LLMCallRepository,
    private readonly llmPriceService: LLMPriceService,
    private readonly requestContext: RequestContextService,
    @Optional() private readonly pipelineMetrics?: PipelineMetrics
  ) {}

  /**
   * Run a call and record how it ended. The adapter reports the tokens as soon as an answer comes, before it checks the
   * answer: one that is cut or does not match the schema is paid for too
   *
   * @param {ILLMCallTarget} target
   * @param {(report: (usage: ILLMUsage) => void) => Promise<T>} run
   *
   * @template T
   *
   * @throws {Error} The error of the call, unchanged
   *
   * @returns {Promise<T>}
   */
  async measure<T>(target: ILLMCallTarget, run: (report: (usage: ILLMUsage) => void) => Promise<T>): Promise<T> {
    const started = performance.now();
    let usage: ILLMUsage | undefined;
    let outcome = LLMCallOutcomeEnum.OK;

    try {
      return await run(reported => {
        usage = reported;
      });
    } catch (error) {
      outcome = outcomeOf(error);

      throw error;
    } finally {
      await this.record({
        ...target,
        outcome,
        usage,
        durationMs: Math.round(performance.now() - started),
        requestId: this.requestContext.currentRequestId()
      });
    }
  }

  /**
   * Count and store a call; a call that cannot be stored is a warning — the answer is worth more than its account
   *
   * @param {Omit<ILLMCall, 'costUSD'>} call
   *
   * @returns {Promise<void>}
   */
  private async record(call: Omit<ILLMCall, 'costUSD'>): Promise<void> {
    const priced = { ...call, costUSD: await this.costOf(call) };

    this.pipelineMetrics?.recordLLMCall(priced);

    try {
      await this.llmCallRepository.create(priced);
    } catch (error) {
      this.logger.warn({ message: 'LLM call not recorded', step: call.step, model: call.model, err: error });
    }
  }

  /**
   * Price of a call; undefined when no answer came, no price holds for it or the prices cannot be read
   *
   * @param {Omit<ILLMCall, 'costUSD'>} call
   *
   * @returns {Promise<number | undefined>}
   */
  private async costOf(call: Omit<ILLMCall, 'costUSD'>): Promise<number | undefined> {
    if (call.usage === undefined) {
      return undefined;
    }

    try {
      return await this.llmPriceService.costUSD(call, call.usage);
    } catch (error) {
      this.logger.warn({ message: 'LLM call not priced', step: call.step, model: call.model, err: error });

      return undefined;
    }
  }
}
