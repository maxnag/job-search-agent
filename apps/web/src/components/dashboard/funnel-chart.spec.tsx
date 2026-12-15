import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { DashboardFunnelNodeEnum } from '@job-agent/shared';

import { renderWithProviders } from '../../../test/render';
import { FunnelChart } from './funnel-chart';

/**
 * A node by its value on the wire
 *
 * @param {string} value
 *
 * @returns {DashboardFunnelNodeEnum}
 */
const node = (value: string): DashboardFunnelNodeEnum => value as DashboardFunnelNodeEnum;

describe('FunnelChart', () => {
  it('draws the chart for the flows', () => {
    const { container } = renderWithProviders(
      <FunnelChart
        links={[
          { source: node('found'), target: node('matched'), value: 6 },
          { source: node('matched'), target: node('applied'), value: 2 }
        ]}
      />
    );

    expect(container.querySelector('.mantine-SankeyChart-root')).not.toBeNull();
    expect(screen.queryByText('No vacancies found in the period')).toBeNull();
  });

  it('says no vacancy was found in the period', () => {
    renderWithProviders(<FunnelChart links={[]} />);

    expect(screen.getByText('No vacancies found in the period')).toBeDefined();
  });
});
