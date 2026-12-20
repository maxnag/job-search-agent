import type { ILLMUsage } from '../interfaces/l-l-m-call.interface.js';
import type { ILLMPrice } from '../interfaces/l-l-m-price.interface.js';

/**
 * Tokens the prices are named for
 *
 * @type {number}
 */
const PRICE_UNIT_TOKENS = 1_000_000;

/**
 * Price of a call in USD by the tier its request falls into; the size of the request counts the tokens of the cache too
 *
 * @param {readonly ILLMPrice[]} tiers From the smallest request to the largest
 * @param {ILLMUsage} usage
 *
 * @returns {number | undefined} undefined when no tier holds for the request
 */
export function llmCostUSD(tiers: readonly ILLMPrice[], usage: ILLMUsage): number | undefined {
  const requestTokens = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  const price = tiers.find(tier => tier.maxRequestTokens === null || requestTokens <= tier.maxRequestTokens);

  if (price === undefined) {
    return undefined;
  }

  const cost =
    usage.inputTokens * price.input +
    usage.outputTokens * price.output +
    usage.cacheReadTokens * price.cacheRead +
    usage.cacheWriteTokens * price.cacheWrite;

  return cost / PRICE_UNIT_TOKENS;
}
