import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../../test/render';
import { ApplicationTabs } from './application-tabs';

vi.mock('next-intl/server', () => import('../../../test/next-intl-server.mock'));

describe('ApplicationTabs', () => {
  it('links both tabs and marks the one shown', async () => {
    renderWithProviders(await ApplicationTabs({ active: 'mailReplies', mailTotal: 0 }));

    const applications = screen.getByRole('link', { name: 'Applications' });
    const mail = screen.getByRole('link', { name: 'Unmatched mail' });

    expect(applications.getAttribute('href')).toBe('/en/applications');
    expect(mail.getAttribute('href')).toBe('/en/applications/mail-replies');
    expect(mail.getAttribute('aria-current')).toBe('page');
    expect(applications.hasAttribute('aria-current')).toBe(false);
  });

  it('shows the number of the replies waiting, none when no reply waits', async () => {
    const { unmount } = renderWithProviders(await ApplicationTabs({ active: 'applications', mailTotal: 3 }));

    expect(screen.getByRole('link', { name: /^Unmatched mail/ }).textContent).toBe('Unmatched mail3');

    unmount();
    renderWithProviders(await ApplicationTabs({ active: 'applications', mailTotal: 0 }));

    expect(screen.getByRole('link', { name: /^Unmatched mail/ }).textContent).toBe('Unmatched mail');
  });
});
