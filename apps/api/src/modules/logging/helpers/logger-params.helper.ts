import type { Params } from 'nestjs-pino';

import {
  type ILogOutput,
  type ILogSettings,
  LOG_MESSAGE_KEY,
  LOG_REDACT_PATHS,
  LOG_REQUEST_ID_KEY,
  LogLevelEnum,
  STDERR_FD,
  STDOUT_FD,
  logTargets,
  loggerLevel,
  withErrorFields
} from '@job-agent/shared';

import { DURATION_KEY, assignRequestId, isUnlogged, requestLevel, requestLine, requestMessage } from './http-request-line.helper.js';

/**
 * Service name of a command
 *
 * @type {string}
 */
const CLI_SERVICE_NAME = 'cli';

/**
 * Settings of the logger of a process
 *
 * @param {ILogSettings} settings
 * @param {ILogOutput} output
 * @param {readonly string[]} unloggedPaths
 *
 * @returns {Params}
 */
function paramsFor(settings: ILogSettings, output: ILogOutput, unloggedPaths: readonly string[]): Params {
  return {
    pinoHttp: {
      level: loggerLevel(settings, output),
      messageKey: LOG_MESSAGE_KEY,
      redact: [...LOG_REDACT_PATHS],
      formatters: { log: withErrorFields },
      transport: { targets: logTargets(settings, output) },
      genReqId: assignRequestId,
      quietReqLogger: true,
      customAttributeKeys: { reqId: LOG_REQUEST_ID_KEY, responseTime: DURATION_KEY },
      customLogLevel: requestLevel,
      customSuccessMessage: requestMessage,
      customErrorMessage: requestMessage,
      customSuccessObject: (request, response, value: Record<string, unknown>) => requestLine(request, response, value[DURATION_KEY]),
      customErrorObject: (request, response, _error, value: Record<string, unknown>) => requestLine(request, response, value[DURATION_KEY]),
      autoLogging: { ignore: request => isUnlogged(request.url, unloggedPaths) },
      serializers: { req: () => undefined, res: () => undefined }
    }
  };
}

/**
 * Settings of the logger of a server: JSON on stdout, one flat line per request, the request id on every line of a
 * request
 *
 * @param {ILogSettings} settings
 * @param {string} serviceName `api`, `worker`
 * @param {readonly string[]} unloggedPaths Paths that write no request line, with everything under them: health
 * checks, a queue board
 *
 * @returns {Params}
 */
export function serverLoggerParams(settings: ILogSettings, serviceName: string, unloggedPaths: readonly string[]): Params {
  return paramsFor(settings, { serviceName, destination: STDOUT_FD }, unloggedPaths);
}

/**
 * Settings of the logger of an MCP server: the same lines under `mcp-<server>`, written to stderr — one line on stdout
 * breaks the session
 *
 * @param {ILogSettings} settings
 * @param {string} serverName
 *
 * @returns {Params}
 */
export function mcpLoggerParams(settings: ILogSettings, serverName: string): Params {
  return paramsFor(settings, { serviceName: `mcp-${serverName}`, destination: STDERR_FD }, []);
}

/**
 * Settings of the logger of a command: readable lines of the given level on stderr — stdout carries the result of the
 * command — and every line of the settings' level to the store under `cli`
 *
 * @param {ILogSettings} settings
 * @param {LogLevelEnum} terminalLevel
 *
 * @returns {Params}
 */
export function cliLoggerParams(settings: ILogSettings, terminalLevel: LogLevelEnum): Params {
  return paramsFor(settings, { serviceName: CLI_SERVICE_NAME, destination: STDERR_FD, terminalLevel }, []);
}
