import { Injectable } from '@nestjs/common';

import { llmCalls } from '@job-agent/db';

import { DatabaseService } from '../../database/services/database.service.js';
import type { ILLMCall } from '../interfaces/l-l-m-call.interface.js';

/**
 * Stores the calls of the LLM
 */
@Injectable()
export class LLMCallRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Store a call
   *
   * @param {ILLMCall} call
   *
   * @returns {Promise<void>}
   */
  async create(call: ILLMCall): Promise<void> {
    await this.databaseService.db.insert(llmCalls).values({
      llm_call_provider: call.provider,
      llm_call_model: call.model,
      llm_call_step: call.step,
      llm_call_outcome: call.outcome,
      llm_call_input_tokens: call.usage?.inputTokens,
      llm_call_output_tokens: call.usage?.outputTokens,
      llm_call_cache_read_tokens: call.usage?.cacheReadTokens,
      llm_call_cache_write_tokens: call.usage?.cacheWriteTokens,
      llm_call_cost_usd: call.costUSD,
      llm_call_duration_ms: call.durationMs,
      llm_call_request_id: call.requestId
    });
  }
}
