import 'server-only';

import { startMetrics } from '@job-agent/metrics';
import { LogServiceNameEnum } from '@job-agent/shared';

import { webEnv } from './env';
import { WEB_VERSION } from './web-version';

/**
 * `context` of the lines about the metrics
 *
 * @type {string}
 */
const LOG_CONTEXT = 'WebMetrics';

/**
 * Start the metrics of the web server: its runtime, CPU and memory. The machine is measured by the API. The lines about
 * them are a chain of their own, outside any request
 *
 * @returns {Promise<void>}
 */
export async function startWebMetrics(): Promise<void> {
  const { requestLogger } = await import('./logger');
  const logger = requestLogger(LOG_CONTEXT, crypto.randomUUID());

  startMetrics({
    endpoint: webEnv.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT,
    intervalMs: webEnv.METRICS_EXPORT_INTERVAL_MS,
    serviceName: LogServiceNameEnum.WEB,
    version: WEB_VERSION,
    collectHost: false,
    onSendingLost: error => {
      logger.warn({ message: 'Metrics not sent, no more lines until they are', reason: error.message });
    },
    onSendingRestored: () => {
      logger.info({ message: 'Metrics sent again' });
    }
  });
}
