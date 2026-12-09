import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UIChangeTopicEnum } from '@job-agent/shared';

import { holdStream } from '@/live-updates/hold-stream.helper';
import type { ILiveUpdateMessage } from '@/live-updates/live-update-message.interface';
import { streamStateStore } from '@/live-updates/stream-state.store';

import { LiveUpdates } from './live-updates';

const refresh = vi.hoisted(() => vi.fn());
const pathname = vi.hoisted(() => ({ current: '/sources' }));

vi.mock('@/i18n/navigation', () => ({ usePathname: () => pathname.current }));
vi.mock('@/live-updates/use-gapped-refresh', () => ({ useGappedRefresh: () => refresh }));
vi.mock('@/live-updates/hold-stream.helper', () => ({ holdStream: vi.fn(() => Promise.resolve()) }));

/**
 * A `BroadcastChannel` of the tab, the other tabs played by the spec
 */
class FakeChannel extends EventTarget {
  /**
   * Every channel opened, in order
   *
   * @var {FakeChannel[]}
   */
  static readonly opened: FakeChannel[] = [];

  /**
   * Messages sent to the other tabs
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly postMessage = vi.fn();

  /**
   * Close the channel
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly close = vi.fn();

  /**
   * @param {string} name
   */
  constructor(readonly name: string) {
    super();
    FakeChannel.opened.push(this);
  }

  /**
   * A message from another tab
   *
   * @param {ILiveUpdateMessage} message
   *
   * @returns {void}
   */
  receive(message: ILiveUpdateMessage): void {
    this.dispatchEvent(new MessageEvent('message', { data: message }));
  }
}

describe('LiveUpdates', () => {
  let lockRequest: ReturnType<typeof vi.fn>;

  /**
   * Give this tab the lock, as the browser does when no other tab holds it
   *
   * @returns {Promise<(message: ILiveUpdateMessage) => void>} What the stream tells through
   */
  const takeLock = async (): Promise<(message: ILiveUpdateMessage) => void> => {
    const [, , callback] = lockRequest.mock.calls[0] as [string, { signal: AbortSignal }, () => Promise<void>];

    await act(async () => {
      await callback();
    });

    const [, tell] = vi.mocked(holdStream).mock.calls[0] ?? [];

    return tell as (message: ILiveUpdateMessage) => void;
  };

  beforeEach(() => {
    FakeChannel.opened.length = 0;
    pathname.current = '/sources';
    refresh.mockReset();
    vi.mocked(holdStream).mockClear();
    lockRequest = vi.fn(() => new Promise(() => undefined));
    vi.stubGlobal('BroadcastChannel', FakeChannel);
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: lockRequest } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'locks');
    streamStateStore.setLost(false);
  });

  it('renders nothing and waits for the lock of the browser', () => {
    const { container } = render(<LiveUpdates />);

    expect(container.innerHTML).toBe('');
    expect(lockRequest).toHaveBeenCalledWith('jsa-live-updates', { signal: expect.any(AbortSignal) as AbortSignal }, expect.any(Function));
    expect(FakeChannel.opened[0]?.name).toBe('jsa-live-updates');
  });

  it('holds the stream with the lock and passes each message to the other tabs', async () => {
    render(<LiveUpdates />);

    const tell = await takeLock();

    act(() => tell({ topic: UIChangeTopicEnum.SOURCES }));

    expect(FakeChannel.opened[0]?.postMessage).toHaveBeenCalledWith({ topic: 'sources' });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('refreshes for a topic the page shows, never for another', () => {
    render(<LiveUpdates />);

    act(() => FakeChannel.opened[0]?.receive({ topic: UIChangeTopicEnum.RESUMES }));
    expect(refresh).not.toHaveBeenCalled();

    act(() => FakeChannel.opened[0]?.receive({ topic: UIChangeTopicEnum.CANDIDATES }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('reads the address the page has now', () => {
    const { rerender } = render(<LiveUpdates />);

    pathname.current = '/resumes';
    rerender(<LiveUpdates />);
    act(() => FakeChannel.opened[0]?.receive({ topic: UIChangeTopicEnum.RESUMES }));

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('leaves the page of a record as it is when the opened marks change, and refreshes the list the browser brings back', () => {
    pathname.current = '/vacancies/12';
    const { rerender } = render(<LiveUpdates />);

    act(() => FakeChannel.opened[0]?.receive({ topic: UIChangeTopicEnum.VIEWED }));
    expect(refresh).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    pathname.current = '/vacancies';
    rerender(<LiveUpdates />);
    expect(refresh).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    pathname.current = '/companies';
    rerender(<LiveUpdates />);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('refreshes nothing on a link to a list after the marks changed — the list is rendered anew', () => {
    pathname.current = '/companies/northwind';
    const { rerender } = render(<LiveUpdates />);

    act(() => FakeChannel.opened[0]?.receive({ topic: UIChangeTopicEnum.VIEWED }));
    pathname.current = '/companies';
    rerender(<LiveUpdates />);

    expect(refresh).not.toHaveBeenCalled();
  });

  it('refreshes the page of a record for a topic other than the opened marks', () => {
    pathname.current = '/vacancies/12';
    render(<LiveUpdates />);

    act(() => FakeChannel.opened[0]?.receive({ topic: UIChangeTopicEnum.VACANCIES }));

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('marks the stream lost without refreshing, and refreshes everything when it returns', () => {
    render(<LiveUpdates />);

    act(() => FakeChannel.opened[0]?.receive({ streamLost: true }));
    expect(streamStateStore.isLost()).toBe(true);
    expect(refresh).not.toHaveBeenCalled();

    act(() => FakeChannel.opened[0]?.receive({}));
    expect(streamStateStore.isLost()).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('gives the lock up, closes the channel and stays silent when the page goes', async () => {
    const { unmount } = render(<LiveUpdates />);
    const tell = await takeLock();
    const [, options] = lockRequest.mock.calls[0] as [string, { signal: AbortSignal }];
    const [signal] = vi.mocked(holdStream).mock.calls[0] ?? [];

    unmount();
    tell({ topic: UIChangeTopicEnum.SOURCES });

    expect(options.signal.aborted).toBe(true);
    expect(signal?.aborted).toBe(true);
    expect(FakeChannel.opened[0]?.close).toHaveBeenCalled();
    expect(FakeChannel.opened[0]?.postMessage).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('survives a lock request that is refused', async () => {
    lockRequest.mockRejectedValue(new DOMException('aborted', 'AbortError'));

    const { unmount } = render(<LiveUpdates />);

    await act(async () => Promise.resolve());

    expect(() => unmount()).not.toThrow();
  });
});
