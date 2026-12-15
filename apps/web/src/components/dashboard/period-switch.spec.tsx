import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useListAddress } from '@/ui-state/use-list-address';

import { renderWithProviders } from '../../../test/render';
import { PeriodSwitch } from './period-switch';

const open = vi.fn();

vi.mock('@/ui-state/use-list-address', () => ({ useListAddress: vi.fn(() => ({ isPending: false, open })) }));

describe('PeriodSwitch', () => {
  beforeEach(() => {
    open.mockReset();
  });

  it('offers 24 hours, 3, 7 and 30 days, the shown one chosen', () => {
    renderWithProviders(<PeriodSwitch days={30} />);

    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(screen.getByRole('radio', { name: '24 hours' })).toBeDefined();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: '30 days' }).checked).toBe(true);
  });

  it('remembers the choice of the home page and changes the address, the default period without a query', async () => {
    renderWithProviders(<PeriodSwitch days={30} />);

    await userEvent.click(screen.getByRole('radio', { name: '3 days' }));
    await userEvent.click(screen.getByRole('radio', { name: '7 days' }));

    expect(vi.mocked(useListAddress)).toHaveBeenCalledWith('/');
    expect(open.mock.calls).toEqual([['days=3'], ['']]);
  });

  it('names the days in Ukrainian', () => {
    renderWithProviders(<PeriodSwitch days={7} />, 'uk');

    expect(screen.getByRole('radio', { name: '24 години' })).toBeDefined();
    expect(screen.getByRole('radio', { name: '3 дні' })).toBeDefined();
    expect(screen.getByRole('radio', { name: '30 днів' })).toBeDefined();
  });
});
