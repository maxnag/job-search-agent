import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { APIHealthStatusEnum } from '@/server/a-p-i-health-status.enum';
import { healthAPI } from '@/server/api/health.a-p-i';

import { renderWithProviders } from '../../test/render';
import { APIStatus, APIStatusFallback } from './a-p-i-status';

vi.mock('next-intl/server', () => import('../../test/next-intl-server.mock'));
vi.mock('@/server/api/health.a-p-i', () => ({ healthAPI: { status: vi.fn() } }));
vi.mock('@/server/web-version', () => ({ WEB_VERSION: '2.0.0' }));

/**
 * Hover the badge with the given text and return the text of its tooltip
 *
 * @param {string} text
 *
 * @returns {Promise<string>}
 */
async function tooltipOf(text: string): Promise<string> {
  await userEvent.hover(screen.getByText(text));

  return (await screen.findByRole('tooltip')).textContent;
}

describe('APIStatus', () => {
  it.each([
    [APIHealthStatusEnum.OK, 'API: running', 'teal'],
    [APIHealthStatusEnum.DEGRADED, 'API: running, not answering: Postgres and Redis', 'yellow'],
    [APIHealthStatusEnum.DOWN, 'API: not reachable', 'red']
  ])('shows %s as its text in its colour', async (status, text, color) => {
    vi.mocked(healthAPI.status).mockResolvedValue({
      status,
      outOfFunds: [],
      downParts: status === APIHealthStatusEnum.DEGRADED ? ['postgres', 'redis'] : []
    });

    renderWithProviders(await APIStatus({}));

    const badge = screen.getByText(text).closest('.mantine-Badge-root');

    expect(badge?.getAttribute('style')).toContain(`--mantine-color-${color}`);
  });

  it('shows the versions and the uptime in the tooltip, nothing more on the badge', async () => {
    vi.mocked(healthAPI.status).mockResolvedValue({
      status: APIHealthStatusEnum.OK,
      version: '1.0.0',
      uptimeSeconds: 177600,
      outOfFunds: [],
      downParts: []
    });

    renderWithProviders(await APIStatus({}));

    expect(screen.getByText('API: running').closest('.mantine-Badge-root')?.textContent).toBe('API: running');
    expect(await tooltipOf('API: running')).toBe('API 1.0.0UI 2.0.0Up 2d 1h 20m');
  });

  it('shows only the version of the UI when the API is not reachable', async () => {
    vi.mocked(healthAPI.status).mockResolvedValue({ status: APIHealthStatusEnum.DOWN, outOfFunds: [], downParts: [] });

    renderWithProviders(await APIStatus({}));

    expect(await tooltipOf('API: not reachable')).toBe('UI 2.0.0');
  });
});

describe('APIStatusFallback', () => {
  it('shows a grey "checking" while the API is asked', async () => {
    renderWithProviders(await APIStatusFallback({}));

    const badge = screen.getByText('API: checking…').closest('.mantine-Badge-root');

    expect(badge?.getAttribute('style')).toContain('--mantine-color-gray');
  });
});

describe('APIStatus on a phone', () => {
  it('shows only the word API, the state in its colour and first in the tooltip', async () => {
    vi.mocked(healthAPI.status).mockResolvedValue({ status: APIHealthStatusEnum.DOWN, outOfFunds: [], downParts: [] });

    renderWithProviders(await APIStatus({ compact: true }));

    const badge = screen.getByText('API').closest('.mantine-Badge-root');

    expect(badge?.getAttribute('style')).toContain('--mantine-color-red');
    expect(await tooltipOf('API')).toBe('API: not reachableUI 2.0.0');
  });

  it('shows only the word API while the API is asked', async () => {
    renderWithProviders(await APIStatusFallback({ compact: true }));

    expect(screen.getByText('API').closest('.mantine-Badge-root')?.getAttribute('title')).toBe('API: checking…');
  });
});
