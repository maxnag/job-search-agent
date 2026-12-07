import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useGappedRefresh } from './use-gapped-refresh';

const router = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('@/i18n/navigation', () => ({ useRouter: () => router }));

describe('useGappedRefresh', () => {
  let hidden: boolean;

  /**
   * Hide or show the tab, as the browser tells it
   *
   * @param {boolean} value
   *
   * @returns {void}
   */
  const setHidden = (value: boolean): void => {
    hidden = value;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    router.refresh.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(document, 'hidden');
  });

  it('refreshes at once', () => {
    const { result } = renderHook(() => useGappedRefresh());

    result.current();

    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it('gives a burst one refresh at its start and one at the end of the 1 second gap', () => {
    const { result } = renderHook(() => useGappedRefresh());

    result.current();
    result.current();
    result.current();

    vi.advanceTimersByTime(999);
    expect(router.refresh).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    expect(router.refresh).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(5000);
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  it('refreshes at once again after a quiet gap', () => {
    const { result } = renderHook(() => useGappedRefresh());

    result.current();
    vi.advanceTimersByTime(1000);
    result.current();

    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  it('keeps a hidden tab as it is and refreshes it once when it is shown', () => {
    const { result } = renderHook(() => useGappedRefresh());

    hidden = true;
    result.current();
    result.current();

    expect(router.refresh).not.toHaveBeenCalled();

    setHidden(false);
    expect(router.refresh).toHaveBeenCalledTimes(1);

    setHidden(true);
    setHidden(false);
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it('keeps a refresh asked within the gap for the tab hidden meanwhile', () => {
    const { result } = renderHook(() => useGappedRefresh());

    result.current();
    result.current();
    hidden = true;
    vi.advanceTimersByTime(1000);

    expect(router.refresh).toHaveBeenCalledTimes(1);

    setHidden(false);
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  it('stops the gap and the listener when the page goes', () => {
    const { result, unmount } = renderHook(() => useGappedRefresh());

    result.current();
    result.current();
    unmount();
    vi.advanceTimersByTime(1000);
    hidden = true;
    setHidden(false);

    expect(router.refresh).toHaveBeenCalledTimes(1);
  });
});
