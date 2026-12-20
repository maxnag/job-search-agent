import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Meter } from '@opentelemetry/api';

import { type IMetricsHandle, startMetrics } from '@job-agent/metrics';
import { LogServiceNameEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';

/**
 * The metrics of the API: starts with the module, before any instrument is created, and sends the last values when the
 * process stops
 */
@Injectable()
export class MetricsService implements OnApplicationShutdown {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(MetricsService.name);

  /**
   * The running metrics; with no address in the settings they record nothing
   *
   * @var {IMetricsHandle}
   */
  private readonly handle: IMetricsHandle;

  /**
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(configService: ConfigService<IEnv, true>) {
    this.handle = startMetrics({
      endpoint: configService.get('OTEL_EXPORTER_OTLP_METRICS_ENDPOINT', { infer: true }),
      intervalMs: configService.get('METRICS_EXPORT_INTERVAL_MS', { infer: true }),
      serviceName: LogServiceNameEnum.API,
      version: configService.get('APP_VERSION', { infer: true }),
      collectHost: true,
      onSendingLost: error => {
        this.logger.warn({ message: 'Metrics not sent, no more lines until they are', reason: error.message });
      },
      onSendingRestored: () => {
        this.logger.log({ message: 'Metrics sent again' });
      }
    });
  }

  /**
   * Where an instrument of the API is created
   *
   * @returns {Meter}
   */
  get meter(): Meter {
    return this.handle.meter;
  }

  /**
   * Send the last values and stop
   *
   * @returns {Promise<void>}
   */
  async onApplicationShutdown(): Promise<void> {
    await this.handle.stop();
  }
}
