import { Injectable, Logger } from '@nestjs/common';

import { ANY_LLM_MODEL } from '@job-agent/shared';

import { llmCostUSD } from '../helpers/llm-cost.helper.js';
import type { ILLMCallTarget, ILLMUsage } from '../interfaces/l-l-m-call.interface.js';
import { LLMPriceRepository } from '../repositories/l-l-m-price.repository.js';

/**
 * Prices a call by the rows of `llm_prices`, read for every call: a price the owner changes holds from the next one
 */
@Injectable()
export class LLMPriceService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(LLMPriceService.name);

  /**
   * Models already named as having no price — one line each, not one per call
   *
   * @var {Set<string>}
   */
  private readonly unpriced = new Set<string>();

  /**
   * @param {LLMPriceRepository} llmPriceRepository
   */
  constructor(private readonly llmPriceRepository: LLMPriceRepository) {}

  /**
   * Price of a call in USD: by the rows of its model, else by the row for every model of the provider
   *
   * @param {Pick<ILLMCallTarget, 'provider' | 'model'>} target
   * @param {ILLMUsage} usage
   *
   * @returns {Promise<number | undefined>} undefined when no price holds for the call
   */
  async costUSD(target: Pick<ILLMCallTarget, 'provider' | 'model'>, usage: ILLMUsage): Promise<number | undefined> {
    const { provider, model } = target;
    const own = await this.llmPriceRepository.findTiers(provider, model);
    const tiers = own.length > 0 ? own : await this.llmPriceRepository.findTiers(provider, ANY_LLM_MODEL);
    const cost = llmCostUSD(tiers, usage);
    const key = `${provider}/${model}`;

    if (cost === undefined && !this.unpriced.has(key)) {
      this.unpriced.add(key);
      this.logger.warn({ message: 'No price in llm_prices, the calls are recorded without a cost', provider, model });
    }

    return cost;
  }
}
