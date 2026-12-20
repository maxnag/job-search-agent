import { index, integer, numeric, pgTable, text } from 'drizzle-orm/pg-core';

import type { LLMCallOutcomeEnum, LLMProviderEnum, LLMStepEnum } from '@job-agent/shared';

import { timestampColumns } from '../columns/timestamp.columns.js';

/**
 * Every call of the LLM with its tokens and price, the failed ones too; never the text of a request or an answer. The
 * tokens are empty when no answer came. `llm_call_input_tokens` leaves out the tokens of the cache, as the provider
 * counts them. `llm_call_cost_usd` is fixed by `llm_prices` at the time of the call, empty for a model without
 * a price there. `llm_call_request_id` leads to the log lines of its chain
 */
export const llmCalls = pgTable(
  'llm_calls',
  {
    llm_call_id: integer('llm_call_id').primaryKey().generatedAlwaysAsIdentity(),
    llm_call_provider: text('llm_call_provider').$type<LLMProviderEnum>().notNull(),
    llm_call_model: text('llm_call_model').notNull(),
    llm_call_step: text('llm_call_step').$type<LLMStepEnum>().notNull(),
    llm_call_outcome: text('llm_call_outcome').$type<LLMCallOutcomeEnum>().notNull(),
    llm_call_input_tokens: integer('llm_call_input_tokens'),
    llm_call_output_tokens: integer('llm_call_output_tokens'),
    llm_call_cache_read_tokens: integer('llm_call_cache_read_tokens'),
    llm_call_cache_write_tokens: integer('llm_call_cache_write_tokens'),
    llm_call_cost_usd: numeric('llm_call_cost_usd', { precision: 14, scale: 8, mode: 'number' }),
    llm_call_duration_ms: integer('llm_call_duration_ms').notNull(),
    llm_call_request_id: text('llm_call_request_id'),
    ...timestampColumns()
  },
  table => [index('llm_calls_dt_create_idx').on(table.dt_create)]
);
