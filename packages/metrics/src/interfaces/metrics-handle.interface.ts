import type { Meter } from '@opentelemetry/api';

/**
 * The metrics of a running process
 */
export interface IMetricsHandle {
  /**
   * Where the process creates its own instruments; with the metrics switched off it records nothing
   *
   * @var {Meter}
   */
  readonly meter: Meter;

  /**
   * Send the last values and stop, within a time limit; never rejects
   *
   * @returns {Promise<void>}
   */
  stop(): Promise<void>;
}
