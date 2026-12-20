import { describe, expect, it } from 'vitest';

import type { ILLMUsage } from '../interfaces/l-l-m-call.interface.js';
import type { ILLMPrice } from '../interfaces/l-l-m-price.interface.js';
import { llmCostUSD } from './llm-cost.helper.js';

const SMALL: ILLMPrice = { maxRequestTokens: 100_000, input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 };
const LARGE: ILLMPrice = { maxRequestTokens: null, input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0.625 };

/**
 * Tokens of a call, the missing ones zero
 *
 * @param {Partial<ILLMUsage>} tokens
 *
 * @returns {ILLMUsage}
 */
function usage(tokens: Partial<ILLMUsage>): ILLMUsage {
  return { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, ...tokens };
}

describe('llmCostUSD', () => {
  it('prices each kind of tokens per million', () => {
    const tokens = { inputTokens: 5000, outputTokens: 1000, cacheReadTokens: 10_000, cacheWriteTokens: 2000 };

    expect(llmCostUSD([SMALL, LARGE], usage(tokens))).toBeCloseTo(0.00135, 10);
  });

  it.each([
    ['at the limit of the tier', 100_000, 0.01],
    ['one token over it, the whole request', 100_001, 0.0500005]
  ])('takes the price of a request %s', (_case, inputTokens, expected) => {
    expect(llmCostUSD([SMALL, LARGE], usage({ inputTokens }))).toBeCloseTo(expected, 10);
  });

  it('counts the tokens of the cache into the size of the request, those of the answer not', () => {
    expect(llmCostUSD([SMALL, LARGE], usage({ inputTokens: 1, cacheReadTokens: 100_000 }))).toBeCloseTo(0.0050005, 10);
    expect(llmCostUSD([SMALL, LARGE], usage({ inputTokens: 1000, outputTokens: 120_000 }))).toBeCloseTo(0.0601, 10);
  });

  it('gives zero for a free model, and nothing where no price holds', () => {
    const free: ILLMPrice = { maxRequestTokens: null, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

    expect(llmCostUSD([free], usage({ inputTokens: 5000 }))).toBe(0);
    expect(llmCostUSD([], usage({ inputTokens: 5000 }))).toBeUndefined();
    expect(llmCostUSD([SMALL], usage({ inputTokens: 100_001 }))).toBeUndefined();
  });
});
