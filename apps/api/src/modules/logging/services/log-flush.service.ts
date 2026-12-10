import { type EventEmitter, once } from 'node:events';
import { setTimeout } from 'node:timers/promises';

import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import pino from 'pino';

/**
 * How long a stopping process waits for its last lines to leave
 *
 * @type {number}
 */
const FLUSH_TIMEOUT_MS = 5000;

/**
 * The stream of pino's transports: a worker thread that sends the lines
 */
interface ITransportStream extends EventEmitter {
  /**
   * Stop taking lines; the worker sends what it holds and closes
   *
   * @returns {void}
   */
  end(): void;
}

/**
 * Sends the last lines before the process stops. pino closes its transports only on `exit`, when the process no longer
 * waits for the OTLP export of the worker: without this the lines of the last second before a stop are lost
 */
@Injectable()
export class LogFlushService implements OnApplicationShutdown {
  /**
   * End the transport stream and wait for its worker to close, at most `FLUSH_TIMEOUT_MS`
   *
   * @returns {Promise<void>}
   */
  async onApplicationShutdown(): Promise<void> {
    const stream = (PinoLogger.root as unknown as Partial<Record<symbol, ITransportStream>>)[pino.symbols.streamSym];

    if (stream === undefined) {
      return;
    }

    const closed = once(stream, 'close');

    stream.end();
    await Promise.race([closed, setTimeout(FLUSH_TIMEOUT_MS)]);
  }
}
