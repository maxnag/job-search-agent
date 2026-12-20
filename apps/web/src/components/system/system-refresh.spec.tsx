import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SystemRefresh } from './system-refresh';

const refresh = vi.hoisted(() => vi.fn());

vi.mock('@/live-updates/use-gapped-refresh', () => ({ useGappedRefresh: () => refresh }));

describe('SystemRefresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks for a refresh every 30 seconds until the page is left', () => {
    const { unmount } = render(<SystemRefresh />);

    vi.advanceTimersByTime(29_999);
    expect(refresh).not.toHaveBeenCalled();

    vi.advanceTimersByTime(30_001);
    expect(refresh).toHaveBeenCalledTimes(2);

    unmount();
    vi.advanceTimersByTime(60_000);
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
