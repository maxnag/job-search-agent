import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  LLMProviderEnum,
  LLMStepEnum,
  QueueNameEnum,
  SystemServiceEnum,
  SystemServiceStateEnum,
  UIColorSchemeEnum
} from '@job-agent/shared';

import { systemAPI } from '@/server/api/system.a-p-i';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';
import { isPhone } from '@/server/device';
import type { SystemType } from '@/server/schemas/system.schema';

import { renderWithProviders } from '../../../../test/render';
import SystemPage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../../test/next-intl-server.mock'));
vi.mock('@/server/api/system.a-p-i', () => ({ systemAPI: { get: vi.fn(), charts: vi.fn() } }));
vi.mock('@/server/api/ui-state.a-p-i', () => ({ uiStateAPI: { find: vi.fn() } }));
/** They need a mounted router and have specs of their own */
vi.mock('@/components/system/system-refresh', () => ({ SystemRefresh: () => null }));
vi.mock('@/components/system/chart-period-switch', () => ({ ChartPeriodSwitch: () => null }));
vi.mock('@/ui-state/remembered-address', () => ({ RememberedAddress: () => null }));
vi.mock('@/server/device', () => ({ isPhone: vi.fn() }));

const TOTALS = { costUSD: 0.0078, calls: 12, failedCalls: 0, unpricedCalls: 0, inputTokens: 5000, outputTokens: 100 };

const SYSTEM: SystemType = {
  version: '1.2.3',
  uptimeSeconds: 3600,
  llmProvider: LLMProviderEnum.ANTHROPIC,
  llmModels: [{ model: 'claude-haiku-5-5', steps: [LLMStepEnum.MAIL, LLMStepEnum.EXTRACT], isMissing: false }],
  services: [
    { service: SystemServiceEnum.API, state: SystemServiceStateEnum.UP },
    { service: SystemServiceEnum.REDIS, state: SystemServiceStateEnum.DOWN }
  ],
  queues: [
    { queue: QueueNameEnum.SEARCH, ready: 2, active: 1, delayed: 3, failed: 56, oldestReadyMs: 300_000 },
    { queue: QueueNameEnum.NOTIFY, ready: 0, active: 0, delayed: 1, failed: 0, oldestReadyMs: 0 }
  ],
  llmSpend: {
    today: TOTALS,
    week: { ...TOTALS, costUSD: 0.12, failedCalls: 2 },
    month: { ...TOTALS, costUSD: 0.6, unpricedCalls: 1 },
    days: [],
    steps: [
      { step: LLMStepEnum.EXTRACT, model: 'claude-haiku-5-5', ...TOTALS },
      { step: LLMStepEnum.RESUME, model: 'unpriced-model', ...TOTALS, costUSD: 0, calls: 1, unpricedCalls: 1 }
    ]
  },
  slowQueries: {
    since: new Date('2026-12-19T06:00:00Z'),
    queries: [{ query: 'select slow', calls: 2, meanMs: 120, maxMs: 200, totalMs: 240 }]
  },
  mac: { memory: { usedBytes: 2 ** 30 * 60, totalBytes: 2 ** 30 * 64 }, disk: null },
  docker: null
};

/**
 * A tree with its async server components rendered: React of the specs draws only ready elements
 *
 * @param {React.ReactNode} node
 *
 * @returns {Promise<React.ReactNode>}
 */
async function resolved(node: React.ReactNode): Promise<React.ReactNode> {
  if (Array.isArray(node)) {
    return Promise.all(node.map(async (child: React.ReactNode) => resolved(child)));
  }

  if (!node || typeof node !== 'object' || !('props' in node)) {
    return node;
  }

  const element = node as React.JSX.Element;
  const type: unknown = element.type;

  if (typeof type === 'function' && type.constructor.name === 'AsyncFunction') {
    return resolved(await (type as (props: unknown) => Promise<React.ReactNode>)(element.props));
  }

  const entries = await Promise.all(
    Object.entries(element.props as Record<string, React.ReactNode>).map(async ([name, value]) => [
      name,
      name === 'children' || name === 'aside' ? await resolved(value) : value
    ])
  );

  return { ...element, props: Object.fromEntries(entries) as unknown };
}

/**
 * Render the page with the given state
 *
 * @param {SystemType | undefined} system
 *
 * @returns {Promise<void>}
 */
async function renderPage(system: SystemType | undefined): Promise<void> {
  vi.mocked(systemAPI.get).mockResolvedValue(system);

  const page = await SystemPage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve({ period: '24h' }) });

  renderWithProviders(await resolved(page));
}

describe('SystemPage', () => {
  beforeEach(() => {
    vi.mocked(uiStateAPI.find).mockResolvedValue({ color_scheme: UIColorSchemeEnum.AUTO, filters_open: {}, searches: {} });
    vi.mocked(systemAPI.charts).mockResolvedValue({ state: SystemServiceStateEnum.DOWN, points: [] });
    vi.mocked(isPhone).mockResolvedValue(false);
  });

  it('names the tab after the page', async () => {
    await expect(generateMetadata()).resolves.toEqual({ title: 'System' });
  });

  it('shows the services, the queues and the spend', async () => {
    await renderPage(SYSTEM);

    expect(screen.getByText('Redis: not answering')).toBeDefined();
    expect(screen.getByText('Version 1.2.3, running for 1h 0m')).toBeDefined();
    expect(screen.getByText('56')).toBeDefined();
    expect(screen.getByText('5m')).toBeDefined();
    expect(screen.getAllByText('$0.0078').length).toBeGreaterThan(0);
    expect(screen.getByText('12 calls, 2 without a usable answer')).toBeDefined();
  });

  it('names the one model of every step beside the provider', async () => {
    await renderPage(SYSTEM);

    expect(screen.getByText('LLM: anthropic, claude-haiku-5-5')).toBeDefined();
  });

  it('names the steps of each model when there are several, and the model the provider does not have', async () => {
    await renderPage({
      ...SYSTEM,
      llmModels: [
        { model: 'model-a', steps: [LLMStepEnum.MAIL, LLMStepEnum.EXTRACT], isMissing: false },
        { model: 'model-b', steps: [LLMStepEnum.RESUME], isMissing: true }
      ]
    });

    expect(screen.getByText('model-a: Kind of an e-mail, Vacancy')).toBeDefined();
    expect(screen.getByText('model-b: Resume — the provider has no such model').getAttribute('style')).toContain('red');
  });

  it('names the provider alone when the models are not known', async () => {
    await renderPage({ ...SYSTEM, llmModels: null });

    expect(screen.getByText('LLM: anthropic')).toBeDefined();
  });

  it('says that the sum is not whole and gives no price to a model without one', async () => {
    await renderPage(SYSTEM);

    expect(screen.getByText(/1 call has no price in llm_prices/)).toBeDefined();
    expect(screen.getByText('unpriced-model').closest('tr')?.textContent).toContain('—');
  });

  it('shows the slow queries last, after the charts', async () => {
    await renderPage(SYSTEM);

    expect(screen.getByText('select slow')).toBeDefined();
    expect(screen.getByText(/Slower than 100 ms on average/)).toBeDefined();
    expect(
      screen
        .getAllByRole('heading')
        .map(({ textContent }) => textContent)
        .slice(-2)
    ).toEqual(['Charts', 'Slowest queries of Postgres']);
  });

  it('hides the slow queries when there are none', async () => {
    await renderPage({ ...SYSTEM, slowQueries: { since: new Date('2026-12-19T06:00:00Z'), queries: [] } });

    expect(screen.queryByText('Slowest queries of Postgres')).toBeNull();
    expect(screen.getByText('Charts')).toBeDefined();
  });

  it('shows the Mac and says what is not known', async () => {
    await renderPage(SYSTEM);

    expect(screen.getByText('60 GB of 64 GB')).toBeDefined();
    expect(screen.getByText('not known')).toBeDefined();
    expect(screen.getByText(/Known only through Prometheus/)).toBeDefined();
    expect(screen.getByText(/Prometheus does not answer, so there are no charts/)).toBeDefined();
    expect(systemAPI.charts).toHaveBeenCalledWith('24h');
  });

  it('links to Grafana on its port', async () => {
    await renderPage(SYSTEM);

    const links = screen.getAllByRole<HTMLAnchorElement>('link', { name: 'Open in Grafana' });

    expect(links.map(({ href }) => href)).toEqual(
      ['metrics-queues', 'metrics-pipeline', 'metrics-system', 'metrics-docker', 'metrics-postgresql'].map(
        uid => `http://localhost:3003/d/${uid}`
      )
    );
  });

  it('gives a phone no links to Grafana', async () => {
    vi.mocked(isPhone).mockResolvedValue(true);
    await renderPage(SYSTEM);

    expect(screen.queryByRole('link', { name: 'Open in Grafana' })).toBeNull();
  });

  it('keeps the rest when Redis and Postgres do not answer', async () => {
    await renderPage({ ...SYSTEM, queues: null, llmSpend: null, slowQueries: null });

    expect(screen.getByText(/Redis does not answer/)).toBeDefined();
    expect(screen.getByText(/the spend is not known/)).toBeDefined();
    expect(screen.getByText(/keeps no statistics/)).toBeDefined();
    expect(screen.getByText('60 GB of 64 GB')).toBeDefined();
  });

  it('says how to start the API when it is not reachable', async () => {
    vi.mocked(systemAPI.charts).mockResolvedValue(undefined);
    await renderPage(undefined);

    expect(screen.getByText(/The API is not reachable.*pnpm mac:start/)).toBeDefined();
    expect(screen.queryByText('Charts')).toBeNull();
  });

  it('says that there were no calls', async () => {
    const none = { ...TOTALS, costUSD: 0, calls: 0 };

    await renderPage({ ...SYSTEM, llmSpend: { today: none, week: none, month: none, days: [], steps: [] } });

    expect(screen.getByText('No calls in the last 30 days')).toBeDefined();
  });
});
