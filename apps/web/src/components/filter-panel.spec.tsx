import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UIDeviceEnum, UIFilterPanelEnum } from '@job-agent/shared';

import { rememberFiltersOpenAction } from '@/ui-state/ui-state.actions';

import { renderWithProviders } from '../../test/render';
import { FilterPanel } from './filter-panel';

vi.mock('@/ui-state/ui-state.actions', () => ({ rememberFiltersOpenAction: vi.fn(async () => Promise.resolve()) }));

/**
 * Render the fold with one field inside
 *
 * @param {{ phone?: boolean, opened?: boolean, aside?: React.ReactNode }} [options]
 * @param {boolean} [options.phone]
 * @param {boolean} [options.opened]
 * @param {React.ReactNode} [options.aside]
 *
 * @returns {void}
 */
function renderPanel(options: { phone?: boolean; opened?: boolean; aside?: React.ReactNode } = {}): void {
  renderWithProviders(
    <FilterPanel
      label="Filters"
      count={3}
      fold={{
        panel: UIFilterPanelEnum.APPLICATIONS,
        device: options.phone ? UIDeviceEnum.PHONE : UIDeviceEnum.DESKTOP,
        opened: options.opened ?? true
      }}
      aside={options.aside}>
      <input aria-label="Country" />
    </FilterPanel>
  );
}

describe('FilterPanel', () => {
  afterEach(() => {
    vi.mocked(rememberFiltersOpenAction).mockClear();
  });

  it('shows the button with the count of the filters in force and the aside next to it', () => {
    renderPanel({ aside: <button type="button">Sets</button> });

    expect(screen.getByRole('button', { name: /^Filters/ }).textContent).toBe('Filters3');
    expect(screen.getByRole('button', { name: 'Sets' })).toBeDefined();
  });

  it('starts open or folded as told, remembering nothing', () => {
    renderPanel({ opened: false });

    expect(screen.getByRole('button', { name: /^Filters/ }).getAttribute('aria-expanded')).toBe('false');
    expect(rememberFiltersOpenAction).not.toHaveBeenCalled();
  });

  it('folds and unfolds on a computer, remembering each choice for its panel on a computer', async () => {
    renderPanel();

    const toggle = screen.getByRole('button', { name: /^Filters/ });

    await userEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(rememberFiltersOpenAction).toHaveBeenLastCalledWith('applications', 'desktop', false);

    await userEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(rememberFiltersOpenAction).toHaveBeenLastCalledWith('applications', 'desktop', true);
    expect(rememberFiltersOpenAction).toHaveBeenCalledTimes(2);
  });

  it('remembers the fold of a phone apart', async () => {
    renderPanel({ phone: true, opened: false });

    await userEvent.click(screen.getByRole('button', { name: /^Filters/ }));

    expect(rememberFiltersOpenAction).toHaveBeenCalledWith('applications', 'phone', true);
  });

  it('keeps the fold on screen when it is not remembered, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    vi.mocked(rememberFiltersOpenAction).mockRejectedValueOnce(new Error('offline'));
    renderPanel();

    const toggle = screen.getByRole('button', { name: /^Filters/ });

    await userEvent.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith({ message: 'Filter panel not remembered', reason: 'offline' }));
    warn.mockRestore();
  });
});
