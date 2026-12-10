import { EventEmitter } from 'node:events';

import { PinoLogger } from 'nestjs-pino';
import pino from 'pino';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LogFlushService } from './log-flush.service.js';

const timers = vi.hoisted(() => ({ setTimeout: vi.fn(async () => new Promise<void>(() => undefined)) }));

vi.mock('node:timers/promises', () => timers);

/**
 * A transport stream whose `end` closes it, or never does
 *
 * @param {boolean} closes
 *
 * @returns {EventEmitter & { end: ReturnType<typeof vi.fn> }}
 */
function streamThat(closes: boolean): EventEmitter & { end: ReturnType<typeof vi.fn> } {
  const stream = new EventEmitter() as EventEmitter & { end: ReturnType<typeof vi.fn> };

  stream.end = vi.fn(() => {
    if (closes) {
      setImmediate(() => stream.emit('close'));
    }
  });

  return stream;
}

/**
 * Make the given stream the one of the root logger
 *
 * @param {unknown} stream
 *
 * @returns {void}
 */
function useRootStream(stream: unknown): void {
  Object.assign(PinoLogger, { root: { [pino.symbols.streamSym]: stream } });
}

describe('LogFlushService', () => {
  const root = PinoLogger.root;

  afterEach(() => {
    Object.assign(PinoLogger, { root });
    timers.setTimeout.mockClear();
  });

  it('ends the transport stream and waits until it closes', async () => {
    const stream = streamThat(true);

    useRootStream(stream);
    await new LogFlushService().onApplicationShutdown();

    expect(stream.end).toHaveBeenCalledOnce();
  });

  it('stops waiting after five seconds when the stream never closes', async () => {
    timers.setTimeout.mockResolvedValueOnce(undefined);
    useRootStream(streamThat(false));

    await expect(new LogFlushService().onApplicationShutdown()).resolves.toBeUndefined();
    expect(timers.setTimeout).toHaveBeenCalledWith(5000);
  });

  it('does nothing when the logger has no transport stream', async () => {
    useRootStream(undefined);

    await expect(new LogFlushService().onApplicationShutdown()).resolves.toBeUndefined();
  });
});
