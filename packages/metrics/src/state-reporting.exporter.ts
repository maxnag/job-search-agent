import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto';

import type { IMetricsSettings } from './interfaces/metrics-settings.interface.js';

/**
 * Arguments of `export` of the OTLP exporter
 */
type ExportArgumentsType = Parameters<OTLPMetricExporter['export']>;

/**
 * The same error with a message: a refused connection to `localhost` fails for each of its addresses, and Node gives
 * such an error a code and no text
 *
 * @param {Error & { code?: unknown }} error
 *
 * @returns {Error}
 */
function withReason(error: Error & { readonly code?: unknown }): Error {
  if (error.message !== '') {
    return error;
  }

  return new Error(typeof error.code === 'string' ? error.code : error.name, { cause: error });
}

/**
 * An OTLP exporter that tells when the sending breaks and when it works again: the SDK keeps failures to itself, and a
 * line for every failed attempt would bury the log while Prometheus is down
 */
export class StateReportingExporter extends OTLPMetricExporter {
  /**
   * Whether the last sending failed
   *
   * @var {boolean}
   */
  private lost = false;

  /**
   * @param {IMetricsSettings} settings
   * @param {number} timeoutMs
   */
  constructor(
    private readonly settings: IMetricsSettings,
    timeoutMs: number
  ) {
    super({ url: settings.endpoint, timeoutMillis: timeoutMs });
  }

  /**
   * Send the metrics and report a change of the outcome
   *
   * @param {ExportArgumentsType[0]} metrics
   * @param {ExportArgumentsType[1]} resultCallback
   *
   * @returns {void}
   */
  override export(metrics: ExportArgumentsType[0], resultCallback: ExportArgumentsType[1]): void {
    super.export(metrics, result => {
      this.report(result.error && withReason(result.error));
      resultCallback(result);
    });
  }

  /**
   * Tell about the outcome only when it differs from the previous one
   *
   * @param {Error | undefined} error
   *
   * @returns {void}
   */
  private report(error: Error | undefined): void {
    if (error !== undefined && !this.lost) {
      this.settings.onSendingLost(error);
    }

    if (error === undefined && this.lost) {
      this.settings.onSendingRestored();
    }

    this.lost = error !== undefined;
  }
}
