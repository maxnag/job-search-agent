/**
 * How a process collects and sends its metrics. The project and the environment are not here: they come from
 * `OTEL_RESOURCE_ATTRIBUTES`, as for the logs
 */
export interface IMetricsSettings {
  /**
   * Address of the OTLP receiver, the whole path; without it nothing is collected or sent
   *
   * @var {string | undefined}
   */
  readonly endpoint?: string;

  /**
   * Interval between two sendings
   *
   * @var {number}
   */
  readonly intervalMs: number;

  /**
   * OpenTelemetry `service.name` of the process, the same as of its logs
   *
   * @var {string}
   */
  readonly serviceName: string;

  /**
   * Version of the process
   *
   * @var {string}
   */
  readonly version: string;

  /**
   * Whether this process also measures the CPU and the network of the machine: one process of the project does
   *
   * @var {boolean}
   */
  readonly collectHost: boolean;

  /**
   * Called when the sending starts to fail — once, not for every attempt
   *
   * @param {Error} error
   *
   * @returns {void}
   */
  onSendingLost(error: Error): void;

  /**
   * Called when the sending works again after a failure
   *
   * @returns {void}
   */
  onSendingRestored(): void;
}
