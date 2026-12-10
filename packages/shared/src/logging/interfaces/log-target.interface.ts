import type { LogLevelEnum } from '../log-level.enum.js';

/**
 * One output of a pino logger, as `transport.targets` takes it; declared here so that `logging/` needs no logger
 * library
 */
export interface ILogTarget {
  /**
   * Module of the transport: `pino/file`, `pino-pretty`, `pino-opentelemetry-transport`
   *
   * @var {string}
   */
  readonly target: string;

  /**
   * Lowest level the target takes
   *
   * @var {LogLevelEnum}
   */
  readonly level: LogLevelEnum;

  /**
   * Options of the transport
   *
   * @var {Readonly<Record<string, unknown>>}
   */
  readonly options: Readonly<Record<string, unknown>>;
}
