import { ANY_LLM_MODEL, LLMProviderEnum } from '@job-agent/shared';

import type { DatabaseExecutor } from '../../interfaces/database-executor.interface.js';
import { llmPrices } from '../../schema/llm-prices.table.js';
import type { ISeedSet } from '../seed-set.interface.js';
import { insertMissingRows } from '../upsert.helper.js';

/**
 * Prices of the models `llm-settings` starts with, as of 2026-12-20:
 * https://platform.claude.com/docs/en/about-claude/pricing. Rows the owner has tuned are kept
 *
 * @type {ISeedSet}
 */
export const llmPricesSeed: ISeedSet = {
  name: 'llm-prices',

  /**
   * Insert the missing rows
   *
   * @param {DatabaseExecutor} db
   *
   * @returns {Promise<number>}
   */
  async run(db: DatabaseExecutor): Promise<number> {
    return insertMissingRows({
      db,
      table: llmPrices,
      target: [llmPrices.llm_price_provider, llmPrices.llm_price_model, llmPrices.llm_price_max_request_tokens],
      rows: [
        {
          llm_price_provider: LLMProviderEnum.ANTHROPIC,
          llm_price_model: 'claude-haiku-5-5',
          llm_price_max_request_tokens: 100_000,
          llm_price_input: 0.1,
          llm_price_output: 0.5,
          llm_price_cache_read: 0.01,
          llm_price_cache_write: 0.125
        },
        {
          llm_price_provider: LLMProviderEnum.ANTHROPIC,
          llm_price_model: 'claude-haiku-5-5',
          llm_price_max_request_tokens: null,
          llm_price_input: 0.5,
          llm_price_output: 2.5,
          llm_price_cache_read: 0.05,
          llm_price_cache_write: 0.625
        },
        {
          llm_price_provider: LLMProviderEnum.OLLAMA,
          llm_price_model: ANY_LLM_MODEL,
          llm_price_max_request_tokens: null,
          llm_price_input: 0,
          llm_price_output: 0,
          llm_price_cache_read: 0,
          llm_price_cache_write: 0
        }
      ]
    });
  }
};
