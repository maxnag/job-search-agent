import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import type { Params } from 'nestjs-pino';
import type { TransportMultiOptions, TransportTargetOptions } from 'pino';
import { describe, expect, it, vi } from 'vitest';

import { MCPServerNameEnum } from '@job-agent/mcp';
import { LogLevelEnum } from '@job-agent/shared';

import { createConfigMock } from '../../test/config-service.mock.js';
import type { IEnv } from './env.schema.js';
import { cliLoggerParams, loggerParams, mcpLoggerParams, requestIdOf, requestLogLevel } from './logger-params.helper.js';

const response = (statusCode: number): Response => ({ statusCode }) as Response;

type Build = (configService: ConfigService<IEnv, true>) => Params<Request, Response>;

const LOKI = 'http://localhost:3100/otlp';

const pinoHttpOf = (build: Build, env: Partial<Record<keyof IEnv, unknown>>): { level: string; transport: TransportMultiOptions } =>
  build(createConfigMock({ LOG_LEVEL: 'info', APP_VERSION: 'dev', ...env })).pinoHttp as {
    level: string;
    transport: TransportMultiOptions;
  };

const targetsOf = (build: Build, env: Partial<Record<keyof IEnv, unknown>>): readonly TransportTargetOptions[] =>
  pinoHttpOf(build, env).transport.targets as readonly TransportTargetOptions[];

const destinations = (build: Build, env: Partial<Record<keyof IEnv, unknown>>): unknown[] =>
  targetsOf(build, env).map(target => (target.options as { destination?: number } | undefined)?.destination);

const serviceName = (build: Build): unknown => {
  const loki = targetsOf(build, { NODE_ENV: 'production', OTEL_EXPORTER_OTLP_ENDPOINT: LOKI }).find(
    target => target.target === 'pino-opentelemetry-transport'
  );

  return (loki?.options as { resourceAttributes: Record<string, unknown> }).resourceAttributes['service.name'];
};

const mcp: Build = configService => mcpLoggerParams(configService, MCPServerNameEnum.JOBS_DB);

const cli =
  (terminalLevel: LogLevelEnum): Build =>
  configService =>
    cliLoggerParams(configService, terminalLevel);

const targets = (env: Partial<Record<keyof IEnv, unknown>>): string[] => {
  const pinoHttp = loggerParams(createConfigMock({ LOG_LEVEL: 'info', APP_VERSION: 'dev', ...env })).pinoHttp as {
    transport: TransportMultiOptions;
  };

  return pinoHttp.transport.targets.map(target => (target as { target: string }).target);
};

describe('requestLogLevel', () => {
  it.each([
    [200, 'info'],
    [404, 'info'],
    [429, 'warn'],
    [503, 'warn'],
    [500, 'error']
  ])('logs a %s response as %s', (statusCode, level) => {
    expect(requestLogLevel({} as Request, response(statusCode))).toBe(level);
  });

  it('logs a request that threw as an error, whatever the status', () => {
    expect(requestLogLevel({} as Request, response(200), new Error('boom'))).toBe('error');
  });
});

describe('loggerParams', () => {
  it('prints readable lines in development', () => {
    expect(targets({ NODE_ENV: 'development' })).toEqual(['pino-pretty']);
  });

  it('prints JSON lines elsewhere', () => {
    expect(targets({ NODE_ENV: 'production' })).toEqual(['pino/file']);
  });

  it('also ships to Loki when an OTLP endpoint is set', () => {
    expect(targets({ NODE_ENV: 'production', OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:3100/otlp' })).toEqual([
      'pino/file',
      'pino-opentelemetry-transport'
    ]);
  });

  describe('autoLogging', () => {
    const ignore = (url: string): boolean => {
      const pinoHttp = loggerParams(createConfigMock({ NODE_ENV: 'production', LOG_LEVEL: 'info', BULL_BOARD_PATH: '/queues' }))
        .pinoHttp as {
        autoLogging: { ignore: (request: Request) => boolean };
      };

      return pinoHttp.autoLogging.ignore({ url } as Request);
    };

    it.each([
      '/health',
      '/health?probe=1',
      '/api/events',
      '/queues',
      '/queues/',
      '/queues/api/queues?activeQueue=search',
      '/queues/static/app.js'
    ])('does not log %s', url => {
      expect(ignore(url)).toBe(true);
    });

    it.each(['/queuesX', '/api/vacancies?page=2'])('logs %s', url => {
      expect(ignore(url)).toBe(false);
    });
  });
});

describe('service name', () => {
  it.each([
    ['the API', loggerParams, 'api'],
    ['the jobs-db MCP server', mcp, 'mcp-jobs-db'],
    ['a command', cli(LogLevelEnum.WARN), 'cli']
  ])('ships the lines of %s to Loki as %s', (_process, build, name) => {
    expect(serviceName(build)).toBe(name);
  });
});

describe('mcpLoggerParams', () => {
  it.each(['development', 'production'])('writes every line of an MCP server to stderr in %s, the API to stdout', nodeEnv => {
    expect(destinations(mcp, { NODE_ENV: nodeEnv })).toEqual([2]);
    expect(destinations(loggerParams, { NODE_ENV: nodeEnv })).toEqual([1]);
  });

  it('ships to Loki the same way, nothing on stdout', () => {
    expect(destinations(mcp, { NODE_ENV: 'production', OTEL_EXPORTER_OTLP_ENDPOINT: LOKI })).toEqual([2, undefined]);
  });
});

describe('cliLoggerParams', () => {
  it.each(['development', 'production'])('prints readable lines to stderr in %s — stdout carries the result', nodeEnv => {
    const [terminal] = targetsOf(cli(LogLevelEnum.WARN), { NODE_ENV: nodeEnv });

    expect(terminal?.target).toBe('pino-pretty');
    expect(destinations(cli(LogLevelEnum.WARN), { NODE_ENV: nodeEnv })).toEqual([2]);
  });

  it('prints the level of the command at the terminal and ships LOG_LEVEL to Loki', () => {
    const levels = targetsOf(cli(LogLevelEnum.WARN), { NODE_ENV: 'production', LOG_LEVEL: 'debug', OTEL_EXPORTER_OTLP_ENDPOINT: LOKI }).map(
      target => target.level
    );

    expect(levels).toEqual(['warn', 'debug']);
  });

  it.each([
    ['debug', 'info', 'debug'],
    ['warn', 'debug', 'debug'],
    ['warn', 'info', 'info']
  ])('lets through the lower level: terminal %s, LOG_LEVEL %s → %s', (terminalLevel, logLevel, level) => {
    expect(pinoHttpOf(cli(terminalLevel as LogLevelEnum), { NODE_ENV: 'production', LOG_LEVEL: logLevel }).level).toBe(level);
  });

  it('keeps the logger at LOG_LEVEL for the API', () => {
    expect(pinoHttpOf(loggerParams, { NODE_ENV: 'production', LOG_LEVEL: 'warn' }).level).toBe('warn');
  });
});

describe('error of a line', () => {
  const serializeErr = (error: Record<string, unknown>): Record<string, unknown> => {
    const pinoHttp = loggerParams(createConfigMock({ NODE_ENV: 'production', LOG_LEVEL: 'info' })).pinoHttp as {
      serializers: { err: (error: Record<string, unknown>) => Record<string, unknown> };
    };

    return pinoHttp.serializers.err(error);
  };

  const STACK = 'Error: ENOENT: no such file\n    at open (node:internal/fs/promises:1:1)\n    at readFile (node:internal/fs/promises:2:2)';

  it('keeps the text of the error out of err — it is the message of the line', () => {
    expect(serializeErr({ type: 'Error', message: 'ENOENT: no such file', stack: STACK })).not.toHaveProperty('message');
  });

  it('keeps the frames of the stack without the header that repeats the text', () => {
    expect(serializeErr({ type: 'Error', message: 'ENOENT: no such file', stack: STACK }).stack).toBe(
      '    at open (node:internal/fs/promises:1:1)\n    at readFile (node:internal/fs/promises:2:2)'
    );
  });

  it('keeps a stack that has no frames as it is', () => {
    expect(serializeErr({ type: 'Error', message: 'boom', stack: 'Error: boom' }).stack).toBe('Error: boom');
  });

  it('keeps the type, the code and the other fields of the error', () => {
    expect(serializeErr({ type: 'Error', message: 'boom', stack: STACK, code: 'ENOENT' })).toMatchObject({ type: 'Error', code: 'ENOENT' });
  });
});

describe('line of a request', () => {
  const pinoHttp = (): {
    customSuccessObject: (request: Request, response: Response, value: object) => object;
    customErrorObject: (request: Request, response: Response, error: Error, value: object) => object;
  } =>
    loggerParams(createConfigMock({ NODE_ENV: 'production', LOG_LEVEL: 'info' })).pinoHttp as {
      customSuccessObject: (request: Request, response: Response, value: object) => object;
      customErrorObject: (request: Request, response: Response, error: Error, value: object) => object;
    };

  it('names HTTP as the context of a finished request', () => {
    expect(pinoHttp().customSuccessObject({} as Request, response(200), { duration_ms: 5 })).toEqual({ duration_ms: 5, context: 'HTTP' });
  });

  it('names HTTP as the context of a failed request', () => {
    expect(pinoHttp().customErrorObject({} as Request, response(500), new Error('boom'), { duration_ms: 5 })).toEqual({
      duration_ms: 5,
      context: 'HTTP'
    });
  });
});

describe('requestIdOf', () => {
  const SENT = '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d';
  const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;

  const answer = (): { response: Response; setHeader: ReturnType<typeof vi.fn> } => {
    const setHeader = vi.fn();

    return { response: { setHeader } as unknown as Response, setHeader };
  };

  const request = (headers: Record<string, unknown>): Request => ({ headers }) as unknown as Request;

  it('takes the request id the web sent and answers with it', () => {
    const { response, setHeader } = answer();

    expect(requestIdOf(request({ 'x-request-id': SENT }), response)).toBe(SENT);
    expect(setHeader).toHaveBeenCalledWith('x-request-id', SENT);
  });

  it('takes a request id in capitals as it is', () => {
    expect(requestIdOf(request({ 'x-request-id': SENT.toUpperCase() }), answer().response)).toBe(SENT.toUpperCase());
  });

  it.each([
    ['nothing', undefined],
    ['text that is not a UUID', 'not-a-uuid'],
    ['a UUID with more around it', `${SENT}-x`],
    ['a repeated header', [SENT, SENT]]
  ])('starts a new request id when the web sent %s, and answers with it', (_case, sent) => {
    const { response, setHeader } = answer();
    const requestId = requestIdOf(request(sent === undefined ? {} : { 'x-request-id': sent }), response);

    expect(requestId).toMatch(UUID);
    expect(requestId).not.toBe(SENT);
    expect(setHeader).toHaveBeenCalledWith('x-request-id', requestId);
  });

  it('is the request id of the HTTP logger', () => {
    const pinoHttp = loggerParams(createConfigMock({ NODE_ENV: 'production', LOG_LEVEL: 'info' })).pinoHttp as { genReqId: unknown };

    expect(pinoHttp.genReqId).toBe(requestIdOf);
  });
});
