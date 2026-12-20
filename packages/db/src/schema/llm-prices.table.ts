import { integer, numeric, pgTable, text, unique } from 'drizzle-orm/pg-core';

import type { LLMProviderEnum } from '@job-agent/shared';

import { timestampColumns } from '../columns/timestamp.columns.js';

/**
 * Prices of the models in USD per million tokens, tuned by hand like `llm_settings`. `llm_price_model` is `*` for every
 * model of a provider without a row of its own — a local runtime is free whatever it runs. A model with a price that
 * depends on the size of the request has a row per tier: `llm_price_max_request_tokens` is the largest request of the
 * tier, the tokens of the cache included, empty for no limit
 */
export const llmPrices = pgTable(
  'llm_prices',
  {
    llm_price_id: integer('llm_price_id').primaryKey().generatedAlwaysAsIdentity(),
    llm_price_provider: text('llm_price_provider').$type<LLMProviderEnum>().notNull(),
    llm_price_model: text('llm_price_model').notNull(),
    llm_price_max_request_tokens: integer('llm_price_max_request_tokens'),
    llm_price_input: numeric('llm_price_input', { precision: 12, scale: 6, mode: 'number' }).notNull(),
    llm_price_output: numeric('llm_price_output', { precision: 12, scale: 6, mode: 'number' }).notNull(),
    llm_price_cache_read: numeric('llm_price_cache_read', { precision: 12, scale: 6, mode: 'number' }).notNull(),
    llm_price_cache_write: numeric('llm_price_cache_write', { precision: 12, scale: 6, mode: 'number' }).notNull(),
    ...timestampColumns()
  },
  table => [
    unique('llm_prices_provider_model_tier_uq')
      .on(table.llm_price_provider, table.llm_price_model, table.llm_price_max_request_tokens)
      .nullsNotDistinct()
  ]
);
