import { z } from 'zod';

import { type ISystem, LLMProviderEnum, LLMStepEnum, QueueNameEnum, SystemServiceEnum, SystemServiceStateEnum } from '@job-agent/shared';

/**
 * A count, never negative
 *
 * @returns {z.ZodNumber}
 */
function count() {
  return z.number().int().nonnegative();
}

/**
 * The fields of the calls of the LLM added up
 */
const totalsFields = {
  cost_usd: z.number().nonnegative(),
  calls: count(),
  failed_calls: count(),
  unpriced_calls: count(),
  input_tokens: count(),
  output_tokens: count()
};

/**
 * The same under the names of the web
 *
 * @param {z.output<z.ZodObject<typeof totalsFields>>} totals
 *
 * @returns {{ costUSD: number, calls: number, failedCalls: number, unpricedCalls: number, inputTokens: number, outputTokens: number }}
 */
function toTotals(totals: z.output<z.ZodObject<typeof totalsFields>>) {
  return {
    costUSD: totals.cost_usd,
    calls: totals.calls,
    failedCalls: totals.failed_calls,
    unpricedCalls: totals.unpriced_calls,
    inputTokens: totals.input_tokens,
    outputTokens: totals.output_tokens
  };
}

/**
 * The calls of the LLM added up
 */
const totalsSchema = z.object(totalsFields).transform(toTotals);

/**
 * How much of a resource is taken
 */
const usageSchema = z
  .object({ used_bytes: z.number().nonnegative(), total_bytes: z.number().positive() })
  .transform(usage => ({ usedBytes: usage.used_bytes, totalBytes: usage.total_bytes }))
  .nullable();

/**
 * Memory and disk of a machine
 */
const machineSchema = z.object({ memory: usageSchema, disk: usageSchema });

/**
 * Answer of `GET /api/system` — the state of the agent now
 */
export const systemSchema = z
  .object({
    version: z.string(),
    uptime_seconds: count(),
    llm_provider: z.enum(LLMProviderEnum),
    llm_models: z
      .array(
        z
          .object({ model: z.string(), steps: z.array(z.enum(LLMStepEnum)), is_missing: z.boolean() })
          .transform(({ is_missing, ...model }) => ({ ...model, isMissing: is_missing }))
      )
      .nullable(),
    services: z.array(z.object({ service: z.enum(SystemServiceEnum), state: z.enum(SystemServiceStateEnum) })),
    queues: z
      .array(
        z
          .object({
            queue: z.enum(QueueNameEnum),
            ready: count(),
            active: count(),
            delayed: count(),
            failed: count(),
            oldest_ready_ms: z.number().nonnegative()
          })
          .transform(({ oldest_ready_ms, ...queue }) => ({ ...queue, oldestReadyMs: oldest_ready_ms }))
      )
      .nullable(),
    llm_spend: z
      .object({
        today: totalsSchema,
        week: totalsSchema,
        month: totalsSchema,
        days: z.array(z.object({ day: z.iso.date(), cost_usd: z.number() }).transform(day => ({ day: day.day, costUSD: day.cost_usd }))),
        steps: z.array(
          z
            .object({ step: z.enum(LLMStepEnum), model: z.string(), ...totalsFields })
            .transform(({ step, model, ...totals }) => ({ step, model, ...toTotals(totals) }))
        )
      })
      .nullable(),
    slow_queries: z
      .object({
        since: z.iso.datetime().transform(since => new Date(since)),
        queries: z.array(
          z
            .object({ query: z.string(), calls: count(), mean_ms: z.number(), max_ms: z.number(), total_ms: z.number() })
            .transform(({ query, calls, mean_ms, max_ms, total_ms }) => ({
              query,
              calls,
              meanMs: mean_ms,
              maxMs: max_ms,
              totalMs: total_ms
            }))
        )
      })
      .nullable(),
    mac: machineSchema,
    docker: machineSchema.nullable()
  })
  .transform(({ uptime_seconds, llm_provider, llm_models, llm_spend, slow_queries, ...system }) => ({
    ...system,
    uptimeSeconds: uptime_seconds,
    llmProvider: llm_provider,
    llmModels: llm_models,
    llmSpend: llm_spend,
    slowQueries: slow_queries
  })) satisfies z.ZodType<unknown, ISystem>;

/**
 * Validated answer of `GET /api/system`
 */
export type SystemType = z.infer<typeof systemSchema>;
