import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';

/**
 * Signals that stop the API: `SIGTERM` from launchd, `SIGINT` from a terminal or the IDE
 *
 * @type {readonly NodeJS.Signals[]}
 */
const STOP_SIGNALS: readonly NodeJS.Signals[] = ['SIGTERM', 'SIGINT'];

/**
 * Tells in the log when the API began to stop and how long the stop took. The start is taken from the signal itself:
 * the shutdown hooks of the modules run one module after another, and none of them is sure to run first
 */
@Injectable()
export class ShutdownLogService implements OnApplicationBootstrap, OnApplicationShutdown {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(ShutdownLogService.name);

  /**
   * When the stop began, once a signal came
   *
   * @var {number | undefined}
   */
  private stoppingSince: number | undefined;

  /**
   * Listener of the stop signals: notes the first one, stops listening and leaves the signal to the shutdown hooks of
   * Nest
   *
   * @param {NodeJS.Signals} signal
   *
   * @var {(signal: NodeJS.Signals) => void}
   */
  private readonly onSignal = (signal: NodeJS.Signals): void => {
    this.removeListeners();
    this.stoppingSince = performance.now();
    this.logger.log({ message: 'API stopping', signal });
  };

  /**
   * Listen to the stop signals
   *
   * @returns {void}
   */
  onApplicationBootstrap(): void {
    for (const signal of STOP_SIGNALS) {
      process.on(signal, this.onSignal);
    }
  }

  /**
   * The last line of the stop, before the global modules close the connections and send the lines
   *
   * @param {string} [signal]
   *
   * @returns {void}
   */
  onApplicationShutdown(signal?: string): void {
    this.removeListeners();

    const durationMs = this.stoppingSince === undefined ? undefined : Math.round(performance.now() - this.stoppingSince);

    this.logger.log({ message: 'API stopped', signal, duration_ms: durationMs });
  }

  /**
   * Stop listening to the signals
   *
   * @returns {void}
   */
  private removeListeners(): void {
    for (const signal of STOP_SIGNALS) {
      process.removeListener(signal, this.onSignal);
    }
  }
}
