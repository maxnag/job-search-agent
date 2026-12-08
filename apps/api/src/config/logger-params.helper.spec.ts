import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import type { Params } from 'nestjs-pino';
import type { TransportMultiOptions, TransportTargetOptions } from 'pino';
import { describe, expect, it } from 'vitest';

import { MCPServerNameEnum } from '@job-agent/mcp';
import { LogLevelEnum } from '@job-agent/shared';

import { createConfigMock } from '../../test/config-service.mock.js';
import type { IEnv } from './env.schema.js';
import { cliLoggerParams, loggerParams, mcpLoggerParams, requestLogLevel } from './logger-params.helper.js';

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
