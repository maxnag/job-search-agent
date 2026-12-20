import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { llmPrices } from '@job-agent/db';
import type { LLMProviderEnum } from '@job-agent/shared';

import { DatabaseService } from '../../database/services/database.service.js';
import type { ILLMPrice } from '../interfaces/l-l-m-price.interface.js';

/**
 * Reads the prices of the models
 */
@Injectable()
export class LLMPriceRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Tiers of the price stored under this very name, from the smallest request to the largest
   *
   * @param {LLMProviderEnum} provider
   * @param {string} model
   *
   * @returns {Promise<ILLMPrice[]>}
   */
  async findTiers(provider: LLMProviderEnum, model: string): Promise<ILLMPrice[]> {
    return this.databaseService.db
      .select({
        maxRequestTokens: llmPrices.llm_price_max_request_tokens,
        input: llmPrices.llm_price_input,
        output: llmPrices.llm_price_output,
        cacheRead: llmPrices.llm_price_cache_read,
        cacheWrite: llmPrices.llm_price_cache_write
      })
      .from(llmPrices)
      .where(and(eq(llmPrices.llm_price_provider, provider), eq(llmPrices.llm_price_model, model)))
      .orderBy(sql`${llmPrices.llm_price_max_request_tokens} asc nulls last`);
  }
}
