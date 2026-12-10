import type { IncomingMessage, ServerResponse } from 'node:http';

import type { Params } from 'nestjs-pino';
import type { TransportMultiOptions, TransportTargetOptions } from 'pino';
import { describe, expect, it } from 'vitest';

import { type ILogSettings, LogLevelEnum } from '@job-agent/shared';

import { assignRequestId } from './http-request-line.helper.js';
import { cliLoggerParams, mcpLoggerParams, serverLoggerParams } from './logger-params.helper.js';

const SETTINGS: ILogSettings = { level: LogLevelEnum.INFO, readable: false, sendOTLP: true };

/**
 * The options of pino-http the params hold
 */
interface IPinoHTTP {
  /**
   * Level of the logger
   *
   * @var {string}
   */
  readonly level: string;

  /**
   * Targets of the lines
   *
   * @var {TransportMultiOptions}
   */
  readonly transport: TransportMultiOptions;

  /**
   * Request id of a request
   *
   * @var {unknown}
   */
  readonly genReqId: unknown;

  /**
   * Which requests write no line
   *
   * @var {{ ignore: (request: IncomingMessage) => boolean }}
   */
  readonly autoLogging: { ignore: (request: IncomingMessage) => boolean };

  /**
   * Fields of a finished request
   *
   * @var {(request: IncomingMessage, response: ServerResponse, value: Record<string, unknown>) => object}
   */
  readonly customSuccessObject: (request: IncomingMessage, response: ServerResponse, value: Record<string, unknown>) => object;

  /**
   * Formatter of every line
   *
   * @var {{ log: (line: Record<string, unknown>) => Record<string, unknown> }}
   */
  readonly formatters: { log: (line: Record<string, unknown>) => Record<string, unknown> };
}

/**
 * The pino-http options of the params
 *
 * @param {Params} params
 *
 * @returns {IPinoHTTP}
 */
function pinoHTTPOf(params: Params): IPinoHTTP {
  return params.pinoHttp as unknown as IPinoHTTP;
}

/**
 * Targets of the params
 *
 * @param {Params} params
 *
 * @returns {readonly TransportTargetOptions[]}
 */
function targetsOf(params: Params): readonly TransportTargetOptions[] {
  return pinoHTTPOf(params).transport.targets as readonly TransportTargetOptions[];
}

/**
 * `service.name` of the lines shipped over OTLP
 *
 * @param {Params} params
 *
 * @returns {unknown}
 */
function serviceNameOf(params: Params): unknown {
  const otlp = targetsOf(params).find(target => target.target === 'pino-opentelemetry-transport');

  return (otlp?.options as { resourceAttributes: Record<string, unknown> }).resourceAttributes['service.name'];
}

const API = serverLoggerParams(SETTINGS, 'api', ['/health', '/queues']);

describe('serverLoggerParams', () => {
  it('writes to stdout and ships under the name of the server', () => {
    expect(targetsOf(API).map(target => (target.options as { destination?: number }).destination)).toEqual([1, undefined]);
    expect(serviceNameOf(API)).toBe('api');
  });

  it('writes no line for the given paths and what lies under them', () => {
    const { ignore } = pinoHTTPOf(API).autoLogging;

    expect(ignore({ url: '/queues/api/queues' } as IncomingMessage)).toBe(true);
    expect(ignore({ url: '/api/vacancies' } as IncomingMessage)).toBe(false);
  });

  it('gives a request its request id and a flat line of a template route', () => {
    const pinoHTTP = pinoHTTPOf(API);
    const line = pinoHTTP.customSuccessObject(
      { method: 'GET', route: { path: '/vacancies', methods: { get: true } }, baseUrl: '/api' } as unknown as IncomingMessage,
      { statusCode: 200 } as ServerResponse,
      { duration_ms: 3, req: {}, res: {} }
    );

    expect(pinoHTTP.genReqId).toBe(assignRequestId);
    expect(line).toEqual({
      context: 'HTTP',
      http_request_method: 'GET',
      http_route: '/api/vacancies',
      http_response_status_code: 200,
      duration_ms: 3
    });
  });

  it('puts the fields of an error at the top of a line', () => {
    expect(pinoHTTPOf(API).formatters.log({ message: 'boom', err: new Error('boom') })).toMatchObject({ exception_type: 'Error' });
  });
});

describe('mcpLoggerParams', () => {
  it('writes every line of an MCP server to stderr, under mcp-<server>', () => {
    const params = mcpLoggerParams(SETTINGS, 'jobs-db');

    expect(targetsOf(params).map(target => (target.options as { destination?: number }).destination)).toEqual([2, undefined]);
    expect(serviceNameOf(params)).toBe('mcp-jobs-db');
  });
});

describe('cliLoggerParams', () => {
  it('prints readable lines of the command level to stderr and ships the settings level under cli', () => {
    const params = cliLoggerParams({ ...SETTINGS, level: LogLevelEnum.DEBUG }, LogLevelEnum.WARN);
    const [terminal, otlp] = targetsOf(params);

    expect(terminal).toEqual(expect.objectContaining({ target: 'pino-pretty', level: 'warn' }));
    expect(otlp?.level).toBe('debug');
    expect(pinoHTTPOf(params).level).toBe('debug');
    expect(serviceNameOf(params)).toBe('cli');
  });
});
