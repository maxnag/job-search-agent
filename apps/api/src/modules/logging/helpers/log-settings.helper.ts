import type { ConfigService } from '@nestjs/config';

import type { ILogSettings } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';

/**
 * Settings of the logger of a process, from its validated configuration: readable lines in development only, OTLP
 * when an endpoint is set. The project and the environment are not here: the exporter reads them from
 * `OTEL_RESOURCE_ATTRIBUTES`
 *
 * @param {ConfigService<IEnv, true>} configService
 *
 * @returns {ILogSettings}
 */
export function logSettings(configService: ConfigService<IEnv, true>): ILogSettings {
  return {
    level: configService.get('LOG_LEVEL', { infer: true }),
    readable: configService.get('NODE_ENV', { infer: true }) === 'development',
    sendOTLP: configService.get('OTEL_EXPORTER_OTLP_ENDPOINT', { infer: true }) !== undefined,
    version: configService.get('APP_VERSION', { infer: true })
  };
}
