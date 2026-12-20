import type { LLMCallOutcomeEnum, LLMProviderEnum, LLMStepEnum } from '@job-agent/shared';

/**
 * Tokens of one call
 */
export interface ILLMUsage {
  /**
   * Tokens of the request, those of the cache left out
   *
   * @var {number}
   */
  readonly inputTokens: number;

  /**
   * Tokens of the answer, the thinking included
   *
   * @var {number}
   */
  readonly outputTokens: number;

  /**
   * Tokens of the request read from the cache
   *
   * @var {number}
   */
  readonly cacheReadTokens: number;

  /**
   * Tokens of the request written to the cache
   *
   * @var {number}
   */
  readonly cacheWriteTokens: number;
}

/**
 * Which model is asked and for which step
 */
export interface ILLMCallTarget {
  /**
   * Provider of the model
   *
   * @var {LLMProviderEnum}
   */
  readonly provider: LLMProviderEnum;

  /**
   * Model that is asked
   *
   * @var {string}
   */
  readonly model: string;

  /**
   * Pipeline step that asks
   *
   * @var {LLMStepEnum}
   */
  readonly step: LLMStepEnum;
}

/**
 * A call that has ended
 */
export interface ILLMCall extends ILLMCallTarget {
  /**
   * How it ended
   *
   * @var {LLMCallOutcomeEnum}
   */
  readonly outcome: LLMCallOutcomeEnum;

  /**
   * Tokens of the call; undefined when no answer came
   *
   * @var {ILLMUsage | undefined}
   */
  readonly usage?: ILLMUsage;

  /**
   * Price of the call; undefined when no answer came or the price of the model is not known
   *
   * @var {number | undefined}
   */
  readonly costUSD?: number;

  /**
   * How long the call took
   *
   * @var {number}
   */
  readonly durationMs: number;

  /**
   * Request id of the chain the call belongs to
   *
   * @var {string | undefined}
   */
  readonly requestId?: string;
}
