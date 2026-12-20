import { describe, expect, it } from 'vitest';

import { LLMStepEnum } from '@job-agent/shared';

import type { ILLMSpendRow } from '../interfaces/llm-spend-row.interface.js';
import { llmSpend, llmSpendStart } from './llm-spend.helper.js';

/** Local time, as the days of the spend are */
const NOW = new Date(2026, 11, 20, 0, 1);

/**
 * A row of one day
 *
 * @param {string} day
 * @param {Partial<ILLMSpendRow>} [changes]
 *
 * @returns {ILLMSpendRow}
 */
function row(day: string, changes: Partial<ILLMSpendRow> = {}): ILLMSpendRow {
  return {
    day,
    step: LLMStepEnum.EXTRACT,
    model: 'claude-haiku-5-5',
    costUSD: 1,
    calls: 10,
    failedCalls: 1,
    unpricedCalls: 0,
    inputTokens: 100,
    outputTokens: 20,
    ...changes
  };
}

describe('llmSpendStart', () => {
  it('is local midnight 29 days before today', () => {
    expect(llmSpendStart(NOW)).toEqual(new Date(2026, 10, 21));
  });
});

describe('llmSpend', () => {
  it('counts today, 7 and 30 days by the local days, today counted', () => {
    const rows = [row('2026-12-20'), row('2026-12-19'), row('2026-12-14'), row('2026-12-13'), row('2026-11-21')];
    const spend = llmSpend(rows, NOW);

    expect([spend.today.cost_usd, spend.week.cost_usd, spend.month.cost_usd]).toEqual([1, 3, 5]);
    expect(spend.month).toEqual({
      cost_usd: 5,
      calls: 50,
      failed_calls: 5,
      unpriced_calls: 0,
      input_tokens: 500,
      output_tokens: 100
    });
  });

  it('gives every one of the 30 days, the empty ones too', () => {
    const { days } = llmSpend([row('2026-12-19', { costUSD: 2 }), row('2026-12-19', { step: LLMStepEnum.MAIL })], NOW);

    expect(days).toHaveLength(30);
    expect(days[0]).toEqual({ day: '2026-11-21', cost_usd: 0 });
    expect(days.slice(-2)).toEqual([
      { day: '2026-12-19', cost_usd: 3 },
      { day: '2026-12-20', cost_usd: 0 }
    ]);
  });

  it('adds the days of a step and a model up, the dearest first, then the most called', () => {
    const free = { costUSD: 0, model: 'qwen3.8:27b-mlx' };
    const { steps } = llmSpend(
      [
        row('2026-12-20', { ...free, step: LLMStepEnum.MAIL, calls: 1 }),
        row('2026-12-20', { ...free, step: LLMStepEnum.LISTING, calls: 5 }),
        row('2026-12-20'),
        row('2026-12-19')
      ],
      NOW
    );

    expect(steps.map(({ step, model, calls, cost_usd }) => [step, model, calls, cost_usd])).toEqual([
      ['extract', 'claude-haiku-5-5', 20, 2],
      ['listing', 'qwen3.8:27b-mlx', 5, 0],
      ['mail', 'qwen3.8:27b-mlx', 1, 0]
    ]);
  });

  it('gives zeros for no calls', () => {
    const spend = llmSpend([], NOW);

    expect(spend.month).toMatchObject({ cost_usd: 0, calls: 0 });
    expect(spend.steps).toEqual([]);
  });
});
