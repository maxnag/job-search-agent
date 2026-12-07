import { act, screen } from '@testing-library/react';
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
      <APIStatusLive>
        <span>API: running</span>
      </APIStatusLive>
    );

    expect(screen.getByText('API: running')).toBeTruthy();
  });

  it('turns red "not reachable" at once when the stream is lost, and back when it returns', () => {
    renderWithProviders(
      <APIStatusLive>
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

  it('shows only the word API on a phone, the state in the title', () => {
    streamStateStore.setLost(true);

    renderWithProviders(
      <APIStatusLive compact>
        <span>API: running</span>
      </APIStatusLive>
    );

    expect(screen.getByText('API').closest('.mantine-Badge-root')?.getAttribute('title')).toBe('API: not reachable');
  });
});
