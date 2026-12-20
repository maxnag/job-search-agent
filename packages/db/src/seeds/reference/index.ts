import type { ISeedSet } from '../seed-set.interface.js';
import { llmPricesSeed } from './llm-prices.seed.js';
import { llmSettingsSeed } from './llm-settings.seed.js';

/**
 * Reference data — run on every environment by `pnpm db:seed`
 *
 * @type {readonly ISeedSet[]}
 */
export const REFERENCE_SEEDS: readonly ISeedSet[] = [llmPricesSeed, llmSettingsSeed];
