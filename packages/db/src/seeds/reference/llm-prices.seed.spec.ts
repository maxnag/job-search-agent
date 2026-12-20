import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LLMProviderEnum } from '@job-agent/shared';

import type { DatabaseExecutor } from '../../interfaces/database-executor.interface.js';
import { llmPrices } from '../../schema/llm-prices.table.js';
import { llmPricesSeed } from './llm-prices.seed.js';

const insertMissingRows = vi.hoisted(() => vi.fn(() => Promise.resolve(3)));

vi.mock('../upsert.helper.js', () => ({ insertMissingRows }));

describe('llmPricesSeed', () => {
  beforeEach(() => {
    insertMissingRows.mockClear();
  });

  it('inserts only the missing rows, keyed by provider, model and tier', async () => {
    const db = {} as DatabaseExecutor;

    await expect(llmPricesSeed.run(db)).resolves.toBe(3);
    expect(insertMissingRows).toHaveBeenCalledWith(
      expect.objectContaining({
        db,
        table: llmPrices,
        target: [llmPrices.llm_price_provider, llmPrices.llm_price_model, llmPrices.llm_price_max_request_tokens]
      })
    );
  });

  it('gives every provider a last tier without a limit, and a local model costs nothing', async () => {
    await llmPricesSeed.run({} as DatabaseExecutor);

    const [[{ rows }]] = insertMissingRows.mock.calls as unknown as [[{ rows: Record<string, unknown>[] }]];
    const unlimited = rows.filter(row => row.llm_price_max_request_tokens === null);

    expect(unlimited.map(row => row.llm_price_provider)).toEqual(Object.values(LLMProviderEnum));
    expect(unlimited.at(-1)).toMatchObject({ llm_price_model: '*', llm_price_input: 0, llm_price_output: 0 });
  });
});
