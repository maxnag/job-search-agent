import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SystemChartPeriodEnum } from '@job-agent/shared';

import { testLogger } from '../../../test/server-logger.mock';
import { systemAPI } from './system.a-p-i';

vi.mock('next/server', () => ({ connection: vi.fn(async () => Promise.resolve()) }));

const TOTALS = { cost_usd: 0.5, calls: 3, failed_calls: 1, unpriced_calls: 0, input_tokens: 100, output_tokens: 10 };

const SYSTEM = {
  version: '1.2.3',
  uptime_seconds: 60,
  llm_provider: 'anthropic',
  llm_models: [{ model: 'claude-haiku-5-5', steps: ['mail'], is_missing: false }],
  services: [{ service: 'redis', state: 'down' }],
  queues: null,
  llm_spend: {
    today: TOTALS,
    week: TOTALS,
    month: TOTALS,
    days: [{ day: '2026-12-20', cost_usd: 0.5 }],
    steps: [{ step: 'extract', model: 'claude-haiku-5-5', ...TOTALS }]
  },
  slow_queries: {
    since: '2026-12-19T06:00:00.000Z',
    queries: [{ query: 'select $1', calls: 2, mean_ms: 120.5, max_ms: 200, total_ms: 241 }]
  },
  mac: { memory: { used_bytes: 44, total_bytes: 64 }, disk: null },
  docker: null
};

const fetchMock = vi.fn();

describe('systemAPI', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock.mockReset());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('gives the state under the names of the web, the parts not read as null', async () => {
    fetchMock.mockResolvedValue(Response.json(SYSTEM));

    const system = await systemAPI.get();

    expect(system).toMatchObject({ uptimeSeconds: 60, llmProvider: 'anthropic', queues: null, docker: null });
    expect(system?.llmModels).toEqual([{ model: 'claude-haiku-5-5', steps: ['mail'], isMissing: false }]);
    expect(system?.mac).toEqual({ memory: { usedBytes: 44, totalBytes: 64 }, disk: null });
    expect(system?.llmSpend?.steps[0]).toMatchObject({ step: 'extract', costUSD: 0.5, failedCalls: 1 });
    expect(system?.slowQueries?.queries[0]).toEqual({ query: 'select $1', calls: 2, meanMs: 120.5, maxMs: 200, totalMs: 241 });
  });

  it('asks for the charts of the period', async () => {
    fetchMock.mockResolvedValue(Response.json({ state: 'off', points: [] }));

    await expect(systemAPI.charts(SystemChartPeriodEnum.WEEK)).resolves.toEqual({ state: 'off', points: [] });
    expect(String(fetchMock.mock.lastCall?.[0])).toContain('/api/system/charts?period=7d');
  });

  it('gives nothing, with a warning, when the API does not answer', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await expect(systemAPI.get()).resolves.toBeUndefined();
    await expect(systemAPI.charts(SystemChartPeriodEnum.DAY)).resolves.toBeUndefined();
    expect(testLogger.warn).toHaveBeenCalledTimes(2);
  });
});
