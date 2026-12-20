import type { LLMStepEnum } from '@job-agent/shared';

/**
 * The calls of one local day, step and model added up
 */
export interface ILLMSpendRow {
  /**
   * Local day, `YYYY-MM-DD`
   *
   * @var {string}
   */
  readonly day: string;

  /**
   * Pipeline step
   *
   * @var {LLMStepEnum}
   */
  readonly step: LLMStepEnum;

  /**
   * Model
   *
   * @var {string}
   */
  readonly model: string;

  /**
   * Price in USD
   *
   * @var {number}
   */
  readonly costUSD: number;

  /**
   * Calls
   *
   * @var {number}
   */
  readonly calls: number;

  /**
   * Calls without a usable answer
   *
   * @var {number}
   */
  readonly failedCalls: number;

  /**
   * Calls with an answer and without a price
   *
   * @var {number}
   */
  readonly unpricedCalls: number;

  /**
   * Tokens of the requests, those of the cache included
   *
   * @var {number}
   */
  readonly inputTokens: number;

  /**
   * Tokens of the answers
   *
   * @var {number}
   */
  readonly outputTokens: number;
}
