import type { LogLevelEnum } from '../log-level.enum.js';

/**
 * Settings of the logger, read from the environment of the process. The project, the environment and the address of
 * the store are not here: the OTLP exporter reads `OTEL_RESOURCE_ATTRIBUTES` and `OTEL_EXPORTER_OTLP_*` itself
 */
export interface ILogSettings {
  /**
   * Lowest level written: `LOG_LEVEL`
   *
   * @var {LogLevelEnum}
   */
  readonly level: LogLevelEnum;

  /**
   * One readable line each instead of JSON: local development only
   *
   * @var {boolean}
   */
  readonly readable: boolean;

  /**
   * Whether the lines also go over OTLP: `OTEL_EXPORTER_OTLP_ENDPOINT` is set
   *
   * @var {boolean}
   */
  readonly sendOTLP: boolean;

  /**
   * Version of the build: OpenTelemetry `service.version`
   *
   * @var {string}
   */
  readonly version?: string;
}
