import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { rememberColorSchemeAction } from '@/ui-state/ui-state.actions';

import en from '../i18n/messages/en.json';
import { ColorSchemeToggle } from './color-scheme-toggle';
import { ThemeProvider } from './theme-provider';

vi.mock('@/ui-state/ui-state.actions', () => ({ rememberColorSchemeAction: vi.fn(async () => Promise.resolve()) }));

/**
 * The theme switch inside the provider, as the layout nests them
 *
 * @param {'light' | 'dark' | 'auto'} colorScheme
 *
 * @returns {React.JSX.Element}
 */
function themed(colorScheme: 'light' | 'dark' | 'auto'): React.JSX.Element {
  return (
    <ThemeProvider colorScheme={colorScheme} locale="en">
      <NextIntlClientProvider locale="en" messages={en}>
        <ColorSchemeToggle />
      </NextIntlClientProvider>
    </ThemeProvider>
  );
}

describe('ThemeProvider', () => {
  afterEach(() => {
    vi.mocked(rememberColorSchemeAction).mockClear();
  });

  it('draws the switch on the server already, set to the theme the layout read', () => {
    const html = renderToString(themed('dark'));

    expect(html).toContain('aria-label="Theme"');
    expect(/<input[^>]*value="dark"[^>]*>/.exec(html)?.[0]).toContain('checked');
    expect(/<input[^>]*value="auto"[^>]*>/.exec(html)?.[0]).not.toContain('checked');
  });

  it('sends the chosen theme to be remembered, keeping nothing in a cookie or the browser storage', async () => {
    render(themed('auto'));

    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }));

    expect(rememberColorSchemeAction).toHaveBeenCalledWith('dark');
    expect(document.cookie).not.toContain('jsa-color-scheme');
    expect(localStorage.getItem('mantine-color-scheme-value')).toBeNull();
    expect(document.documentElement.getAttribute('data-mantine-color-scheme')).toBe('dark');
  });
});
