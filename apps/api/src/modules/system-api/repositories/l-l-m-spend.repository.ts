import { Injectable } from '@nestjs/common';
import { type SQL, gte, ne, sql } from 'drizzle-orm';

import { llmCalls } from '@job-agent/db';
import { LLMCallOutcomeEnum } from '@job-agent/shared';

import { DatabaseService } from '../../database/services/database.service.js';
import type { ILLMSpendRow } from '../interfaces/llm-spend-row.interface.js';

/**
 * Adds up the calls of the LLM
 */
@Injectable()
export class LLMSpendRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * The calls since a moment by local day, step and model
   *
   * @param {Date} since
   * @param {string} timeZone The time zone the days are local to
   *
   * @returns {Promise<ILLMSpendRow[]>}
   */
  async findByDay(since: Date, timeZone: string): Promise<ILLMSpendRow[]> {
    const requestTokens = sql`coalesce(${llmCalls.llm_call_input_tokens}, 0) + coalesce(${llmCalls.llm_call_cache_read_tokens}, 0) + coalesce(${llmCalls.llm_call_cache_write_tokens}, 0)`;
    const unpriced = sql`${llmCalls.llm_call_input_tokens} is not null and ${llmCalls.llm_call_cost_usd} is null`;

    return this.databaseService.db
      .select({
        day: sql<string>`to_char(${llmCalls.dt_create} at time zone ${timeZone}, 'YYYY-MM-DD')`,
        step: llmCalls.llm_call_step,
        model: llmCalls.llm_call_model,
        costUSD: this.sum(sql`${llmCalls.llm_call_cost_usd}`),
        calls: sql<number>`count(*)`.mapWith(Number),
        failedCalls: sql<number>`count(*) filter (where ${ne(llmCalls.llm_call_outcome, LLMCallOutcomeEnum.OK)})`.mapWith(Number),
        unpricedCalls: sql<number>`count(*) filter (where ${unpriced})`.mapWith(Number),
        inputTokens: this.sum(requestTokens),
        outputTokens: this.sum(sql`${llmCalls.llm_call_output_tokens}`)
      })
      .from(llmCalls)
      .where(gte(llmCalls.dt_create, since))
      .groupBy(sql`1`, llmCalls.llm_call_step, llmCalls.llm_call_model);
  }

  /**
   * A sum as a number, zero of nothing
   *
   * @param {SQL} value
   *
   * @returns {SQL<number>}
   */
  private sum(value: SQL): SQL<number> {
    return sql<number>`coalesce(sum(${value}), 0)`.mapWith(Number);
  }
}
