import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SystemChartPeriodEnum } from '@job-agent/shared';

import { renderWithProviders } from '../../../test/render';
import { ChartPeriodSwitch } from './chart-period-switch';

const open = vi.hoisted(() => vi.fn());

vi.mock('@/ui-state/use-list-address', () => ({ useListAddress: () => ({ isPending: false, open }) }));

describe('ChartPeriodSwitch', () => {
  it('marks the period shown and opens the chosen one', async () => {
    renderWithProviders(<ChartPeriodSwitch period={SystemChartPeriodEnum.SIX_HOURS} />);

    expect(screen.getByRole<HTMLInputElement>('radio', { name: '6 hours' }).checked).toBe(true);

    await userEvent.click(screen.getByRole('radio', { name: '7 days' }));

    expect(open).toHaveBeenCalledWith('period=7d');
  });
});
