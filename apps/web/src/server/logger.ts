import { createRequire } from 'node:module';
import { join } from 'node:path';

import pino, { type Logger } from 'pino';
import 'server-only';

import {
  type ILogOutput,
  type ILogSettings,
  type ILogTarget,
  LOG_MESSAGE_KEY,
  LOG_REDACT_PATHS,
  LOG_REQUEST_ID_KEY,
  LogServiceNameEnum,
  STDOUT_FD,
  logTargets,
  withErrorFields
} from '@job-agent/shared';

import { webEnv } from './env';
import { currentRequestId } from './request-id';
import { WEB_VERSION } from './web-version';

/**
 * The web server as a process: `web` on stdout
 *
 * @type {ILogOutput}
 */
const WEB_OUTPUT: ILogOutput = { serviceName: LogServiceNameEnum.WEB, destination: STDOUT_FD };

/**
 * Settings of the logger, from the validated environment of the server
 *
 * @type {ILogSettings}
 */
const settings: ILogSettings = {
  level: webEnv.LOG_LEVEL,
  readable: webEnv.NODE_ENV === 'development',
  sendOTLP: webEnv.OTEL_EXPORTER_OTLP_ENDPOINT !== undefined,
  version: WEB_VERSION
};

/**
 * Finds a package the way the web app does: its folder is the working directory of the build and of the server
 *
 * @type {NodeJS.Require}
 */
const webRequire: NodeJS.Require = createRequire(join(process.cwd(), 'package.json'));

/**
 * The target with the absolute path of its transport. pino looks a name up from the files of the call stack, and with
 * source maps on, as in the build of Next, those are not paths of real files
 *
 * @param {ILogTarget} target
 *
 * @returns {ILogTarget}
 */
function withTransportPath(target: ILogTarget): ILogTarget {
  return { ...target, target: webRequire.resolve(target.target) };
}

/**
 * The one logger of the web server: the same lines and targets as every other process of the project
 *
 * @type {Logger}
 */
const rootLogger: Logger = pino({
  level: settings.level,
  messageKey: LOG_MESSAGE_KEY,
  redact: [...LOG_REDACT_PATHS],
  formatters: { log: withErrorFields },
  transport: { targets: logTargets(settings, WEB_OUTPUT).map(withTransportPath) }
});

/**
 * Logger of a module of the web server: every line carries its `context` and the `request_id` of the request it
 * serves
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
