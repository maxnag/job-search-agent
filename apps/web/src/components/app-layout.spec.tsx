import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { renderWithProviders } from '../../test/render';
import { AppLayout } from './app-layout';

/**
 * Render the frame with a stand-in status and page
 *
 * @param {{ phone?: boolean, collapsed?: boolean }} [options]
 * @param {boolean} [options.phone]
 * @param {boolean} [options.collapsed]
 *
 * @returns {void}
 */
function renderLayout(options: { phone?: boolean; collapsed?: boolean } = {}): void {
  renderWithProviders(
    <AppLayout apiStatus={<span>status of the API</span>} phone={options.phone ?? false} navbarCollapsed={options.collapsed}>
      <p>content of the page</p>
    </AppLayout>
  );
}

/**
 * The menu of the sections
 *
 * @returns {HTMLElement}
 */
function navbar(): HTMLElement {
  return screen.getByRole('link', { name: 'Companies' }).closest('nav') as HTMLElement;
}

describe('AppLayout', () => {
  afterEach(() => {
    document.cookie = 'jsa-navbar-collapsed=; path=/; max-age=0';
  });

  it('shows the title, the API status, the switches, the menu and the page', () => {
    renderLayout();

    expect(screen.getByRole('heading', { level: 4, name: 'Job Search Agent' })).toBeDefined();
    expect(screen.getByText('status of the API')).toBeDefined();
    expect(screen.getByRole('radiogroup', { name: 'Language' })).toBeDefined();
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeDefined();
    expect(screen.getAllByRole('link').map(link => link.textContent)).toEqual([
      'Job Search Agent',
      'Overview',
      'Vacancies',
      'Applications',
      'Companies',
      'Sources',
      'Resumes',
      'System'
    ]);
    expect(screen.getByText('content of the page')).toBeDefined();
  });

  describe('on a phone', () => {
    it('gives the short title and the burger at any width', () => {
      renderLayout({ phone: true });

      expect(screen.getByRole('heading', { level: 4, name: 'Job Agent' })).toBeDefined();
      expect(screen.getByLabelText('Toggle the menu').className).not.toContain('mantine-hidden-from-sm');
    });

    it('opens the menu with the burger and closes it again', async () => {
      renderLayout({ phone: true });

      const burger = screen.getByLabelText('Toggle the menu');

      expect(burger.querySelector('[data-opened]')).toBeNull();

      await userEvent.click(burger);
      expect(burger.querySelector('[data-opened]')).not.toBeNull();

      await userEvent.click(burger);
      expect(burger.querySelector('[data-opened]')).toBeNull();
      expect(document.cookie).not.toContain('jsa-navbar-collapsed');
    });

    it('closes the menu when a section is chosen', async () => {
      renderLayout({ phone: true });

      const burger = screen.getByLabelText('Toggle the menu');

      await userEvent.click(burger);
      window.addEventListener('click', event => event.preventDefault(), { once: true });
      await userEvent.click(screen.getByRole('link', { name: 'Companies' }));

      expect(burger.querySelector('[data-opened]')).toBeNull();
    });

    it('opens the home page by the title and closes the menu', async () => {
      renderLayout({ phone: true });

      const title = screen.getByRole('link', { name: 'Job Agent' });
      const burger = screen.getByLabelText('Toggle the menu');

      expect(title.getAttribute('href')).toBe('/en');
      await userEvent.click(burger);
      window.addEventListener('click', event => event.preventDefault(), { once: true });
      await userEvent.click(title);

      expect(burger.querySelector('[data-opened]')).toBeNull();
    });
  });

  describe('on a computer', () => {
    it('starts unfolded, the burger shown at any width and drawn as three lines', () => {
      renderLayout();

      const burger = screen.getByLabelText('Collapse the menu');

      expect(burger.className).not.toContain('mantine-hidden-from-sm');
      expect(burger.querySelector('[data-opened]')).toBeNull();
      expect(screen.getByRole('link', { name: 'Companies' }).textContent).toBe('Companies');
    });

    it('starts folded into a strip of icons as the cookie left it', () => {
      renderLayout({ collapsed: true });

      expect(screen.getByLabelText('Expand the menu')).toBeDefined();
      expect(screen.getByRole('link', { name: 'Companies' }).textContent).toBe('');
    });

    it('folds and unfolds the menu with the burger, remembering it', async () => {
      renderLayout();

      await userEvent.click(screen.getByLabelText('Collapse the menu'));
      expect(screen.getByRole('link', { name: 'Companies' }).textContent).toBe('');
      expect(document.cookie).toContain('jsa-navbar-collapsed=1');

      await userEvent.click(screen.getByLabelText('Expand the menu'));
      expect(screen.getByRole('link', { name: 'Companies' }).textContent).toBe('Companies');
      expect(document.cookie).toContain('jsa-navbar-collapsed=0');
    });

    it('opens the folded menu over the page while the pointer is on it and folds it back after it leaves', async () => {
      renderLayout({ collapsed: true });

      await userEvent.hover(screen.getByLabelText('Expand the menu'));
      expect(screen.getByRole('link', { name: 'Companies' }).textContent).toBe('Companies');
      expect(navbar().style.width).toBe('220px');

      await userEvent.unhover(screen.getByLabelText('Expand the menu'));
      await userEvent.hover(navbar());
      expect(screen.getByRole('link', { name: 'Companies' }).textContent).toBe('Companies');

      await userEvent.unhover(navbar());
      await waitFor(() => expect(screen.getByRole('link', { name: 'Companies' }).textContent).toBe(''));
      expect(navbar().style.width).toBe('');
    });

    it('folds the opened menu back when a section is chosen', async () => {
      renderLayout({ collapsed: true });

      await userEvent.hover(navbar());
      window.addEventListener('click', event => event.preventDefault(), { once: true });
      await userEvent.click(screen.getByRole('link', { name: 'Companies' }));

      expect(screen.getByRole('link', { name: 'Companies' }).textContent).toBe('');
    });

    it('does not open the unfolded menu over the page with the pointer', async () => {
      renderLayout();

      await userEvent.hover(screen.getByLabelText('Collapse the menu'));

      expect(navbar().style.width).toBe('');
    });

    it('names the burger in Ukrainian under /uk', () => {
      renderWithProviders(
        <AppLayout apiStatus={null} phone={false}>
          <p>page</p>
        </AppLayout>,
        'uk'
      );

      expect(screen.getByLabelText('Згорнути меню')).toBeDefined();
    });
  });

  it('hands the mark of the applications to the menu', () => {
    renderWithProviders(
      <AppLayout apiStatus={null} applicationsBadge={<span>3 waiting</span>} phone={false}>
        <p>content of the page</p>
      </AppLayout>
    );

    expect(screen.getByText('3 waiting').closest('a')?.getAttribute('href')).toBe('/en/applications');
  });
});
