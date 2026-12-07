import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { holdStream, topicOfEvent } from './hold-stream.helper';
import type { ILiveUpdateMessage } from './live-update-message.interface';

/**
 * An `EventSource` the spec drives by hand
 */
class FakeEventSource extends EventTarget {
  /**
   * Waiting for the connection, or opening it again
   *
   * @var {number}
   */
  static readonly CONNECTING = 0;

  /**
   * Open
   *
   * @var {number}
   */
  static readonly OPEN = 1;

  /**
   * Closed for good
   *
   * @var {number}
   */
  static readonly CLOSED = 2;

  /**
   * Every source opened, in order
   *
   * @var {FakeEventSource[]}
   */
  static readonly opened: FakeEventSource[] = [];

  /**
   * State of the connection
   *
   * @var {number}
   */
  readyState = FakeEventSource.CONNECTING;

  /**
   * Close the source
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly close = vi.fn(() => {
    this.readyState = FakeEventSource.CLOSED;
  });

  /**
   * @param {string} url
   */
  constructor(readonly url: string) {
    super();
    FakeEventSource.opened.push(this);
  }

  /**
   * The connection opened
   *
   * @returns {void}
   */
  open(): void {
    this.readyState = FakeEventSource.OPEN;
    this.dispatchEvent(new Event('open'));
  }

  /**
   * The connection failed: lost — the browser opens it again — or refused for good
   *
   * @param {boolean} refused
   *
   * @returns {void}
   */
  fail(refused: boolean): void {
    this.readyState = refused ? FakeEventSource.CLOSED : FakeEventSource.CONNECTING;
    this.dispatchEvent(new Event('error'));
  }

  /**
   * An event of the stream
   *
   * @param {string} type
   * @param {string} data
   *
   * @returns {void}
   */
  send(type: string, data: string): void {
    this.dispatchEvent(new MessageEvent(type, { data }));
  }
}

describe('topicOfEvent', () => {
  it('reads the topic of a change event', () => {
    expect(topicOfEvent('{"topic":"sources"}')).toBe('sources');
  });

  it.each(['sources', '{"topic":"mail"}', '{}', 'null'])('gives nothing for the data %s', data => {
    expect(topicOfEvent(data)).toBeUndefined();
  });
});

describe('holdStream', () => {
  let stop: AbortController;
  let told: ILiveUpdateMessage[];
  let held: Promise<void>;

  /**
   * The last source opened
   *
   * @returns {FakeEventSource}
   */
  const source = (): FakeEventSource => FakeEventSource.opened.at(-1) as FakeEventSource;

  /**
   * Hold the stream, collecting what it tells
   *
   * @param {(message: ILiveUpdateMessage) => void} [tell]
   *
   * @returns {void}
   */
  const hold = (tell: (message: ILiveUpdateMessage) => void = message => told.push(message)): void => {
    held = holdStream(stop.signal, tell);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('EventSource', FakeEventSource);
    FakeEventSource.opened.length = 0;
    stop = new AbortController();
    told = [];
  });

  afterEach(() => {
    stop.abort();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('opens the stream of the web and tells each change by its topic', () => {
    hold();
    source().open();
    source().send('change', '{"topic":"vacancies"}');
    source().send('change', '{"topic":"mail"}');
    source().send('heartbeat', '');

    expect(source().url).toBe('/api/events');
    expect(told).toEqual([{ topic: 'vacancies' }]);
  });

  it('tells a loss once and, when the browser opens the stream again, that anything may have changed', () => {
    hold();
    source().open();
    source().fail(false);
    source().fail(false);

    expect(told).toEqual([{ streamLost: true }]);

    source().open();

    expect(told).toEqual([{ streamLost: true }, {}]);
    expect(FakeEventSource.opened).toHaveLength(1);
  });

  it('tells nothing on the first opening', () => {
    hold();
    source().open();

    expect(told).toEqual([]);
  });

  it('opens a refused stream again after 5 seconds, until it opens', () => {
    hold();
    source().fail(true);

    expect(told).toEqual([{ streamLost: true }]);
    expect(FakeEventSource.opened[0]?.close).toHaveBeenCalled();

    vi.advanceTimersByTime(4999);
    expect(FakeEventSource.opened).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(FakeEventSource.opened).toHaveLength(2);

    source().fail(true);
    vi.advanceTimersByTime(5000);
    source().open();

    expect(FakeEventSource.opened).toHaveLength(3);
    expect(told).toEqual([{ streamLost: true }, {}]);
  });

  it('keeps retrying when telling the loss fails', () => {
    const reported: unknown[] = [];
    const onError = (event: ErrorEvent): void => {
      event.preventDefault();
      reported.push(event.error);
    };

    window.addEventListener('error', onError);
    hold(() => {
      throw new Error('channel closed');
    });
    source().fail(true);
    window.removeEventListener('error', onError);

    expect(reported).toEqual([new Error('channel closed')]);

    vi.advanceTimersByTime(5000);
    expect(FakeEventSource.opened).toHaveLength(2);
  });

  it('closes the stream, drops a planned retry and resolves when the signal ends it', async () => {
    hold();
    source().fail(true);
    stop.abort();
    await held;
    vi.advanceTimersByTime(5000);

    expect(FakeEventSource.opened).toHaveLength(1);
    expect(source().close).toHaveBeenCalled();
  });

  it('opens nothing and resolves at once for a signal that already ended', async () => {
    stop.abort();
    hold();
    await held;

    expect(FakeEventSource.opened).toHaveLength(0);
  });
});
