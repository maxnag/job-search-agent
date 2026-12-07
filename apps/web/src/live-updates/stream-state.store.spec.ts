import { afterEach, describe, expect, it, vi } from 'vitest';

import { streamStateStore } from './stream-state.store';

describe('streamStateStore', () => {
  afterEach(() => {
    streamStateStore.setLost(false);
  });

  it('starts with the stream not lost', () => {
    expect(streamStateStore.isLost()).toBe(false);
  });

  it('tells its listeners when the state changes, and only then', () => {
    const listener = vi.fn();

    streamStateStore.subscribe(listener);
    streamStateStore.setLost(true);
    streamStateStore.setLost(true);

    expect(streamStateStore.isLost()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    streamStateStore.setLost(false);

    expect(streamStateStore.isLost()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('stops telling a listener that unsubscribed', () => {
    const listener = vi.fn();
    const unsubscribe = streamStateStore.subscribe(listener);

    unsubscribe();
    streamStateStore.setLost(true);

    expect(listener).not.toHaveBeenCalled();
  });
});
