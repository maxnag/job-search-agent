import 'server-only';
import { z } from 'zod';

import { LogLevelEnum } from '@job-agent/shared';

/**
 * An empty variable as if it were not set — `.env` leaves an unused key empty
 *
 * @param {unknown} value
 *
 * @returns {unknown}
 */
function emptyToUndefined(value: unknown): unknown {
  return value === '' ? undefined : value;
}

/**
 * True for a bare name or IP of a machine — no scheme, port or path
 *
 * @param {string} name
 *
 * @returns {boolean}
 */
function isHostName(name: string): boolean {
  return URL.parse(`http://${name}`)?.hostname === name;
}

/**
 * Names of machines from a comma-separated variable, in lower case
 */
const hostNamesSchema = z
  .string()
  .default('')
  .transform(value =>
    value
      .split(',')
      .map(name => name.trim().toLowerCase())
      .filter(Boolean)
  )
  .refine(names => names.every(isHostName), 'Names only, comma-separated: no scheme, port or path');

/**
 * Settings of the web server, read once on start; the browser never sees them
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
  WEB_ALLOWED_HOSTS: hostNamesSchema,
  WEB_API_URL: z.url().default('http://127.0.0.1:3000'),
  /** 5 seconds */
  WEB_API_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  /** 3 minutes */
  WEB_API_SLOW_TIMEOUT_MS: z.coerce.number().int().positive().default(180_000),
  GRAFANA_PORT: z.coerce.number().int().positive().default(3003),
  LOG_LEVEL: z.enum(LogLevelEnum).default(LogLevelEnum.INFO),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.preprocess(emptyToUndefined, z.url().optional()),
  OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: z.preprocess(emptyToUndefined, z.url().optional()),
  /** 15 seconds */
  METRICS_EXPORT_INTERVAL_MS: z.coerce.number().int().positive().default(15_000)
});

/**
 * Validated settings of the web server
 *
 * @type {z.infer<typeof envSchema>}
 */
export const webEnv = envSchema.parse(process.env);
