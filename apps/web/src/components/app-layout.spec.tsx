import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '../../test/render';
import { AppLayout } from './app-layout';

/**
 * Render the frame with a stand-in status and page
 *
 * @param {boolean} [phone]
 *
 * @returns {void}
 */
function renderLayout(phone = false): void {
  renderWithProviders(
    <AppLayout apiStatus={<span>status of the API</span>} phone={phone}>
      <p>content of the page</p>
    </AppLayout>
  );
}

describe('AppLayout', () => {
  it('shows the title, the API status, the switches, the menu and the page', () => {
    renderLayout();

    expect(screen.getByRole('heading', { level: 4, name: 'Job Search Agent' })).toBeDefined();
    expect(screen.getByText('status of the API')).toBeDefined();
    expect(screen.getByRole('radiogroup', { name: 'Language' })).toBeDefined();
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeDefined();
    expect(screen.getAllByRole('link').map(link => link.textContent)).toEqual([
      'Job Search Agent',
      'Vacancies',
      'Applications',
      'Companies',
      'Sources',
      'Resumes'
    ]);
    expect(screen.getByText('content of the page')).toBeDefined();
  });

  it('opens the menu with the burger on a narrow screen and closes it again', async () => {
    renderLayout();

    const burger = screen.getByLabelText('Toggle the menu');

    expect(burger.querySelector('[data-opened]')).toBeNull();

    await userEvent.click(burger);
    expect(burger.querySelector('[data-opened]')).not.toBeNull();

    await userEvent.click(burger);
    expect(burger.querySelector('[data-opened]')).toBeNull();
  });

  it('closes the mobile menu when a section is chosen', async () => {
    renderLayout();

    const burger = screen.getByLabelText('Toggle the menu');

    await userEvent.click(burger);
    window.addEventListener('click', event => event.preventDefault(), { once: true });
    await userEvent.click(screen.getByRole('link', { name: 'Companies' }));

    expect(burger.querySelector('[data-opened]')).toBeNull();
  });

  it('opens the vacancies by the title and closes the menu', async () => {
    renderLayout();

    const title = screen.getByRole('link', { name: 'Job Search Agent' });
    const burger = screen.getByLabelText('Toggle the menu');

    expect(title.getAttribute('href')).toBe('/en/vacancies');
    await userEvent.click(burger);
    window.addEventListener('click', event => event.preventDefault(), { once: true });
    await userEvent.click(title);

    expect(burger.querySelector('[data-opened]')).toBeNull();
  });

  it('gives a phone the short title and the burger at any width', () => {
    renderLayout(true);

    expect(screen.getByRole('heading', { level: 4, name: 'Job Agent' })).toBeDefined();
    expect(screen.getByLabelText('Toggle the menu').className).not.toContain('mantine-hidden-from-sm');
  });

  it('hides the burger of a computer from a wide screen up', () => {
    renderLayout();

    expect(screen.getByLabelText('Toggle the menu').className).toContain('mantine-hidden-from-sm');
  });
});
