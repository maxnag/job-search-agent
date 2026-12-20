/**
 * Prices of a model in USD per million tokens, for requests up to a size
 */
export interface ILLMPrice {
  /**
   * Largest request the prices hold for, the tokens of the cache included; null for no limit
   *
   * @var {number | null}
   */
  readonly maxRequestTokens: number | null;

  /**
   * Tokens of the request
   *
   * @var {number}
   */
  readonly input: number;

  /**
   * Tokens of the answer
   *
   * @var {number}
   */
  readonly output: number;

  /**
   * Tokens read from the cache
   *
   * @var {number}
   */
  readonly cacheRead: number;

  /**
   * Tokens written to the cache
   *
   * @var {number}
   */
  readonly cacheWrite: number;
}
