import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { renderWithProviders } from '../../test/render';
import { FilterPanel } from './filter-panel';

/**
 * Render the fold with one field inside
 *
 * @param {{ phone?: boolean, opened?: boolean, aside?: React.ReactNode }} [options]
 * @param options.phone
 * @param options.opened
 * @param options.aside
 *
 * @returns {void}
 */
function renderPanel(options: { phone?: boolean; opened?: boolean; aside?: React.ReactNode } = {}): void {
  renderWithProviders(
    <FilterPanel label="Filters" count={3} phone={options.phone ?? false} initiallyOpened={options.opened ?? true} aside={options.aside}>
      <input aria-label="Country" />
    </FilterPanel>
  );
}

describe('FilterPanel', () => {
  afterEach(() => {
    document.cookie = 'jsa-filters-open=; path=/; max-age=0';
  });

  it('shows the button with the count of the filters in force and the aside next to it', () => {
    renderPanel({ aside: <button type="button">Sets</button> });

    expect(screen.getByRole('button', { name: /^Filters/ }).textContent).toBe('Filters3');
    expect(screen.getByRole('button', { name: 'Sets' })).toBeDefined();
  });

  it('starts open or folded as told', () => {
    renderPanel({ opened: false });

    expect(screen.getByRole('button', { name: /^Filters/ }).getAttribute('aria-expanded')).toBe('false');
  });

  it('folds and unfolds on a computer, remembering it for a computer and keeping the phone', async () => {
    document.cookie = 'jsa-filters-open=phone:0; path=/';
    renderPanel();

    const toggle = screen.getByRole('button', { name: /^Filters/ });

    await userEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.cookie).toContain('jsa-filters-open=phone:0|desktop:0');

    await userEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(document.cookie).toContain('jsa-filters-open=phone:0|desktop:1');
  });

  it('remembers the fold of a phone apart', async () => {
    renderPanel({ phone: true, opened: false });

    await userEvent.click(screen.getByRole('button', { name: /^Filters/ }));

    expect(document.cookie).toContain('jsa-filters-open=phone:1');
  });
});
