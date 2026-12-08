import { randomUUID } from 'node:crypto';

import { HttpStatus } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import type { Params } from 'nestjs-pino';
import { type LevelWithSilent, type TransportTargetOptions, stdSerializers } from 'pino';

import type { MCPServerNameEnum } from '@job-agent/mcp';
import {
  LOG_MESSAGE_KEY,
  LOG_REDACT_PATHS,
  LOG_REQUEST_ID_KEY,
  LOG_SERVICE_NAMESPACE,
  LogLevelEnum,
  LogServiceNameEnum,
  REQUEST_ID_HEADER
} from '@job-agent/shared';

import type { IEnv } from './env.schema.js';

/**
 * Routes whose requests are not logged: polled by Docker and monitors, or a stream the web opens again on every
 * reconnect — they would bury the real events. Bull Board, polling itself from an open tab, is skipped by its prefix
 *
 * @type {ReadonlySet<string>}
 */
const UNLOGGED_PATHS: ReadonlySet<string> = new Set(['/health', '/api/events']);

/**
 * Whether a request is left out of the log: a route of `UNLOGGED_PATHS`, or anything under Bull Board — its page,
 * assets and the API its page polls. The query string is ignored
 *
 * @param {string} url
 * @param {string} bullBoardPath
 *
 * @returns {boolean}
 */
function isUnloggedRequest(url: string, bullBoardPath: string): boolean {
  const [path = ''] = url.split('?', 1);

  return UNLOGGED_PATHS.has(path) || path === bullBoardPath || path.startsWith(`${bullBoardPath}/`);
}

/**
 * File descriptor of stdout — where the API writes its lines
 *
 * @type {number}
 */
const STDOUT_FD = 1;

/**
 * `context` of the line that closes an HTTP request — the request line has no class of its own
 *
 * @type {string}
 */
const HTTP_CONTEXT = 'HTTP';

/**
 * Start of the first frame of a V8 stack: everything before it is the `Type: message` header that repeats the text of
 * the error
 *
 * @type {string}
 */
const FIRST_FRAME = '\n    at ';

/**
 * File descriptor of stderr — where an MCP server writes its lines: its stdout carries the protocol only
 *
 * @type {number}
 */
const STDERR_FD = 2;

/**
 * Where and as whom a process writes its lines
 */
interface ILogOutput {
  /**
   * OpenTelemetry `service.name` of the process — the `service_name` label of its lines in Loki
   *
   * @var {string}
   */
  readonly serviceName: string;

  /**
   * File descriptor the lines are written to
   *
   * @var {number}
   */
  readonly destination: number;

  /**
   * Level of the readable lines a command prints for the person at the terminal, whatever `NODE_ENV` is; Loki still
   * gets `LOG_LEVEL`
   *
   * @var {LogLevelEnum}
   */
  readonly terminalLevel?: LogLevelEnum;
}

/**
 * The lower of two levels: the logger lets through only what its own level allows, so it takes the lowest of its
 * targets
 *
 * @param {LogLevelEnum} first
 * @param {LogLevelEnum} second
 *
 * @returns {LogLevelEnum}
 */
function lowerLevel(first: LogLevelEnum, second: LogLevelEnum): LogLevelEnum {
  const order = Object.values(LogLevelEnum);

  return order.indexOf(first) <= order.indexOf(second) ? first : second;
}

/**
 * A request id as the web sends it: a UUID, nothing else
 *
 * @type {RegExp}
 */
const REQUEST_ID_FORMAT = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

/**
 * Request id of an HTTP request: the one the web sent when it is a UUID, a new one otherwise — the answer carries it
 * back
 *
 * @param {Request} request
 * @param {Response} response
 *
 * @returns {string}
 */
export function requestIdOf(request: Request, response: Response): string {
  const sent = request.headers[REQUEST_ID_HEADER];
  const requestId = typeof sent === 'string' && REQUEST_ID_FORMAT.test(sent) ? sent : randomUUID();

  response.setHeader(REQUEST_ID_HEADER, requestId);

  return requestId;
}

/**
 * Level of the line that closes a request, by who has to act: unavailability and rate limits are handled (`warn`),
 * any other 5xx is a failure (`error`), everything else is an ordinary event (`info`)
 *
 * @param {Request} _request
 * @param {Response} response
 * @param {Error} error
 *
 * @returns {LevelWithSilent}
 */
export function requestLogLevel(_request: Request, response: Response, error?: Error): LevelWithSilent {
  if (response.statusCode === +HttpStatus.TOO_MANY_REQUESTS || response.statusCode === +HttpStatus.SERVICE_UNAVAILABLE) {
    return LogLevelEnum.WARN;
  }

  if (error !== undefined || response.statusCode >= +HttpStatus.INTERNAL_SERVER_ERROR) {
    return LogLevelEnum.ERROR;
  }

  return LogLevelEnum.INFO;
}

/**
 * An error as pino's standard serializer gives it: type, message, stack and the error's own fields
 */
type SerializedError = ReturnType<typeof stdSerializers.err>;

/**
 * An error as a log line keeps it: its type, code and other own fields, and the stack without the `Type: message`
 * header — the text of the error is the message of the line already, said once. pino-http passes the error through
 * pino's standard serializer before this one
 *
 * @param {SerializedError} error
 *
 * @returns {Record<string, unknown>}
 */
function serializeError(error: SerializedError): Record<string, unknown> {
  const { message: _message, stack, ...fields } = error;
  const firstFrame = stack.indexOf(FIRST_FRAME);

  return { ...fields, stack: firstFrame === -1 ? stack : stack.slice(firstFrame + 1) };
}

/**
 * Where the lines go: one readable line each in development or for a command at the terminal, JSON otherwise — both
 * to the descriptor of the output; with an OTLP endpoint also to Loki, under the service name of the output. The
 * exporter reads the endpoint from `OTEL_EXPORTER_OTLP_ENDPOINT` itself
 *
 * @param {ConfigService<IEnv, true>} configService
 * @param {ILogOutput} output
 *
 * @returns {TransportTargetOptions[]}
 */
function logTargets(configService: ConfigService<IEnv, true>, output: ILogOutput): TransportTargetOptions[] {
  const level = configService.get('LOG_LEVEL', { infer: true });
  const nodeEnv = configService.get('NODE_ENV', { infer: true });
  const { destination, terminalLevel } = output;
  const readable = (readableLevel: LogLevelEnum): TransportTargetOptions => ({
    target: 'pino-pretty',
    level: readableLevel,
    options: { messageKey: LOG_MESSAGE_KEY, singleLine: true, ignore: 'pid,hostname', destination }
  });
  const targets: TransportTargetOptions[] = [];

  if (terminalLevel !== undefined) {
    targets.push(readable(terminalLevel));
  } else if (nodeEnv === 'development') {
    targets.push(readable(level));
  } else {
    targets.push({ target: 'pino/file', level, options: { destination } });
  }

  if (configService.get('OTEL_EXPORTER_OTLP_ENDPOINT', { infer: true }) !== undefined) {
    targets.push({
      target: 'pino-opentelemetry-transport',
      level,
      options: {
        messageKey: LOG_MESSAGE_KEY,
        resourceAttributes: {
          'service.name': output.serviceName,
          'service.namespace': LOG_SERVICE_NAMESPACE,
          'service.version': configService.get('APP_VERSION', { infer: true }),
          'deployment.environment.name': nodeEnv
        }
      }
    });
  }

  return targets;
}

/**
 * Settings of the logger of a process, its lines written to its output
 *
 * @param {ConfigService<IEnv, true>} configService
 * @param {ILogOutput} output
 *
 * @returns {Params<Request, Response>}
 */
function paramsFor(configService: ConfigService<IEnv, true>, output: ILogOutput): Params<Request, Response> {
  const bullBoardPath = configService.get('BULL_BOARD_PATH', { infer: true });
  const level = configService.get('LOG_LEVEL', { infer: true });

  return {
    pinoHttp: {
      level: output.terminalLevel === undefined ? level : lowerLevel(level, output.terminalLevel),
      messageKey: LOG_MESSAGE_KEY,
      redact: [...LOG_REDACT_PATHS],
      transport: { targets: logTargets(configService, output) },
      genReqId: requestIdOf,
      quietReqLogger: true,
      customAttributeKeys: { reqId: LOG_REQUEST_ID_KEY, responseTime: 'duration_ms' },
      customLogLevel: requestLogLevel,
      customSuccessObject: (_request, _response, value: object) => ({ ...value, context: HTTP_CONTEXT }),
      customErrorObject: (_request, _response, _error, value: object) => ({ ...value, context: HTTP_CONTEXT }),
      autoLogging: { ignore: request => isUnloggedRequest(request.url ?? '', bullBoardPath) },
      serializers: {
        err: serializeError,
        req: (request: Pick<Request, 'method' | 'url'>) => ({ method: request.method, url: request.url }),
        res: (response: Pick<Response, 'statusCode'>) => ({ status_code: response.statusCode })
      }
    }
  };
}

/**
 * Settings of the API logger: JSON lines with the request id on every line of a request, request lines without
 * headers or bodies, credentials redacted
 *
 * @param {ConfigService<IEnv, true>} configService
 *
 * @returns {Params<Request, Response>}
 */
export function loggerParams(configService: ConfigService<IEnv, true>): Params<Request, Response> {
  return paramsFor(configService, { serviceName: LogServiceNameEnum.API, destination: STDOUT_FD });
}

/**
 * Settings of the logger of an MCP server: the same lines under `mcp-<server>`, written to stderr — one line on stdout
 * breaks the session
 *
 * @param {ConfigService<IEnv, true>} configService
 * @param {MCPServerNameEnum} serverName
 *
 * @returns {Params<Request, Response>}
 */
export function mcpLoggerParams(configService: ConfigService<IEnv, true>, serverName: MCPServerNameEnum): Params<Request, Response> {
  return paramsFor(configService, { serviceName: `mcp-${serverName}`, destination: STDERR_FD });
}

/**
 * Settings of the logger of a command: readable lines of the given level on stderr — stdout carries the result of the
 * command — and every line of `LOG_LEVEL` to Loki under `cli`
 *
 * @param {ConfigService<IEnv, true>} configService
 * @param {LogLevelEnum} terminalLevel
 *
 * @returns {Params<Request, Response>}
 */
export function cliLoggerParams(configService: ConfigService<IEnv, true>, terminalLevel: LogLevelEnum): Params<Request, Response> {
  return paramsFor(configService, { serviceName: LogServiceNameEnum.CLI, destination: STDERR_FD, terminalLevel });
}
