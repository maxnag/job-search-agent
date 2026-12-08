import pino, { type Logger, type TransportTargetOptions } from 'pino';
import 'server-only';

import {
  LOG_MESSAGE_KEY,
  LOG_REDACT_PATHS,
  LOG_REQUEST_ID_KEY,
  LOG_SERVICE_NAMESPACE,
  LogServiceNameEnum,
  logErrorFields
} from '@job-agent/shared';

import { webEnv } from './env';
import { currentRequestId } from './request-id';
import { WEB_VERSION } from './web-version';

/**
 * File descriptor of stdout — where the web server writes its lines
 *
 * @type {number}
 */
const STDOUT_FD = 1;

/**
 * Where the lines go: one readable line each in development, JSON otherwise; with an OTLP endpoint also to Loki,
 * under `web` — the same shape as the lines of the API
 *
 * @returns {TransportTargetOptions[]}
 */
function logTargets(): TransportTargetOptions[] {
  const level = webEnv.LOG_LEVEL;
  const targets: TransportTargetOptions[] = [
    webEnv.NODE_ENV === 'development'
      ? {
          target: 'pino-pretty',
          level,
          options: { messageKey: LOG_MESSAGE_KEY, singleLine: true, ignore: 'pid,hostname', destination: STDOUT_FD }
        }
      : { target: 'pino/file', level, options: { destination: STDOUT_FD } }
  ];

  if (webEnv.OTEL_EXPORTER_OTLP_ENDPOINT !== undefined) {
    targets.push({
      target: 'pino-opentelemetry-transport',
      level,
      options: {
        messageKey: LOG_MESSAGE_KEY,
        resourceAttributes: {
          'service.name': LogServiceNameEnum.WEB,
          'service.namespace': LOG_SERVICE_NAMESPACE,
          'service.version': WEB_VERSION,
          'deployment.environment.name': webEnv.NODE_ENV
        }
      }
    });
  }

  return targets;
}

/**
 * The one logger of the web server. An error is typed by its `name`: the build shortens the names of classes, so the
 * name of the constructor says nothing
 *
 * @type {Logger}
 */
const rootLogger: Logger = pino({
  level: webEnv.LOG_LEVEL,
  messageKey: LOG_MESSAGE_KEY,
  redact: [...LOG_REDACT_PATHS],
  serializers: { err: (error: Error) => logErrorFields({ ...pino.stdSerializers.err(error), type: error.name }) },
  transport: { targets: logTargets() }
});

/**
 * Logger of a class or a module of the web server: every line carries its `context` and the `request_id` of the
 * request it serves
 *
 * @param {string} context
 *
 * @returns {Promise<Logger>}
 */
export async function serverLogger(context: string): Promise<Logger> {
  return rootLogger.child({ context, [LOG_REQUEST_ID_KEY]: await currentRequestId() });
}

/**
 * Logger of a line whose request id is known already — an error Next reports outside the request
 *
 * @param {string} context
 * @param {string} requestId
 *
 * @returns {Logger}
 */
export function requestLogger(context: string, requestId: string): Logger {
  return rootLogger.child({ context, [LOG_REQUEST_ID_KEY]: requestId });
}
