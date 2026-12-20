import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SystemChartPeriodEnum } from '@job-agent/shared';

import { renderWithProviders } from '../../../test/render';
import { SpendChart } from './spend-chart';
import { SystemCharts } from './system-charts';

const POINT = {
  at: '2026-12-20T10:00:00.000Z',
  macCPU: 0.1,
  macMemory: 0.7,
  dockerMemory: null,
  apiMemory: 400_000_000,
  webMemory: null,
  queues: { search: 1, email: 0, extract: null, notify: 0 }
};

describe('SystemCharts', () => {
  it.each([SystemChartPeriodEnum.HOUR, SystemChartPeriodEnum.WEEK])('draws three charts for %s, gaps included', period => {
    renderWithProviders(<SystemCharts points={[POINT]} period={period} />);

    expect(screen.getByText('Load')).toBeDefined();
    expect(screen.getByText('Memory of the processes')).toBeDefined();
    expect(screen.getByText('Jobs ready to run')).toBeDefined();
  });
});

describe('SpendChart', () => {
  it('draws the days', () => {
    const { container } = renderWithProviders(<SpendChart days={[{ day: '2026-12-20', costUSD: 0.5 }]} />);

    expect(container.querySelector('.recharts-responsive-container')).not.toBeNull();
  });
});
