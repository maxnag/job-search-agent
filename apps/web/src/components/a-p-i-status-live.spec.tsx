import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { streamStateStore } from '@/live-updates/stream-state.store';

import { renderWithProviders } from '../../test/render';
import { APIStatusLive } from './a-p-i-status-live';

describe('APIStatusLive', () => {
  afterEach(() => {
    streamStateStore.setLost(false);
  });

  it('shows the badge of the server while the stream is open', () => {
    renderWithProviders(
      <APIStatusLive webVersion="2.0.0">
        <span>API: running</span>
      </APIStatusLive>
    );

    expect(screen.getByText('API: running')).toBeTruthy();
  });

  it('turns red "not reachable" at once when the stream is lost, and back when it returns', () => {
    renderWithProviders(
      <APIStatusLive webVersion="2.0.0">
        <span>API: running</span>
      </APIStatusLive>
    );

    act(() => streamStateStore.setLost(true));

    const badge = screen.getByText('API: not reachable').closest('.mantine-Badge-root');

    expect(badge?.getAttribute('style')).toContain('--mantine-color-red');
    expect(screen.queryByText('API: running')).toBeNull();

    act(() => streamStateStore.setLost(false));

    expect(screen.getByText('API: running')).toBeTruthy();
  });

  it('shows only the version of the UI in the tooltip when the stream is lost', async () => {
    streamStateStore.setLost(true);

    renderWithProviders(
      <APIStatusLive webVersion="2.0.0">
        <span>API: running</span>
      </APIStatusLive>
    );

    await userEvent.hover(screen.getByText('API: not reachable'));

    expect((await screen.findByRole('tooltip')).textContent).toBe('UI 2.0.0');
  });

  it('shows only the word API on a phone, the state first in the tooltip', async () => {
    streamStateStore.setLost(true);

    renderWithProviders(
      <APIStatusLive compact webVersion="2.0.0">
        <span>API: running</span>
      </APIStatusLive>
    );

    await userEvent.hover(screen.getByText('API'));

    expect((await screen.findByRole('tooltip')).textContent).toBe('API: not reachableUI 2.0.0');
  });
});
