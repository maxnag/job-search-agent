import type { ISystemLLMSpend, ISystemLLMStep, ISystemLLMTotals } from '@job-agent/shared';

import { localDay } from '../../applications/helpers/local-day.helper.js';
import type { ILLMSpendRow } from '../interfaces/llm-spend-row.interface.js';

/**
 * Days of the longest period, today counted
 *
 * @type {number}
 */
const MONTH_DAYS = 30;

/**
 * Days of the week before and including today
 *
 * @type {number}
 */
const WEEK_DAYS = 7;

/**
 * Local midnight a number of days before the day of a moment
 *
 * @param {Date} now
 * @param {number} daysBack
 *
 * @returns {Date}
 */
function midnight(now: Date, daysBack: number): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysBack);
}

/**
 * Rows added up
 *
 * @param {readonly ILLMSpendRow[]} rows
 *
 * @returns {ISystemLLMTotals}
 */
function totals(rows: readonly ILLMSpendRow[]): ISystemLLMTotals {
  const sum = (read: (row: ILLMSpendRow) => number): number => rows.reduce((total, row) => total + read(row), 0);

  return {
    cost_usd: sum(row => row.costUSD),
    calls: sum(row => row.calls),
    failed_calls: sum(row => row.failedCalls),
    unpriced_calls: sum(row => row.unpricedCalls),
    input_tokens: sum(row => row.inputTokens),
    output_tokens: sum(row => row.outputTokens)
  };
}

/**
 * Rows by step and model, the dearest first, then the most called
 *
 * @param {readonly ILLMSpendRow[]} rows
 *
 * @returns {ISystemLLMStep[]}
 */
function byStep(rows: readonly ILLMSpendRow[]): ISystemLLMStep[] {
  const groups = Map.groupBy(rows, row => `${row.step}/${row.model}`);

  return [...groups.values()]
    .flatMap(group => group.slice(0, 1).map(({ step, model }) => ({ step, model, ...totals(group) })))
    .sort((left, right) => right.cost_usd - left.cost_usd || right.calls - left.calls);
}

/**
 * The first moment of the longest period: local midnight 29 days before today
 *
 * @param {Date} now
 *
 * @returns {Date}
 */
export function llmSpendStart(now: Date): Date {
  return midnight(now, MONTH_DAYS - 1);
}

/**
 * The spend of today, the last 7 and the last 30 local days, each day of them and each step
 *
 * @param {readonly ILLMSpendRow[]} rows The calls since `llmSpendStart`
 * @param {Date} now
 *
 * @returns {ISystemLLMSpend}
 */
export function llmSpend(rows: readonly ILLMSpendRow[], now: Date): ISystemLLMSpend {
  const days = Array.from({ length: MONTH_DAYS }, (_, index) => localDay(midnight(now, MONTH_DAYS - 1 - index)));
  const since = (count: number): ILLMSpendRow[] => rows.filter(row => days.slice(-count).includes(row.day));

  return {
    today: totals(since(1)),
    week: totals(since(WEEK_DAYS)),
    month: totals(since(MONTH_DAYS)),
    days: days.map(day => ({ day, cost_usd: totals(rows.filter(row => row.day === day)).cost_usd })),
    steps: byStep(rows)
  };
}
