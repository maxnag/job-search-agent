import { describe, expect, it } from 'vitest';

import type { ILogOutput } from './interfaces/log-output.interface.js';
import type { ILogSettings } from './interfaces/log-settings.interface.js';
import { LogLevelEnum } from './log-level.enum.js';
import { logLevelOf, logTargets, loggerLevel } from './log-targets.helper.js';
import { STDERR_FD, STDOUT_FD } from './log.constants.js';

const SETTINGS: ILogSettings = { level: LogLevelEnum.INFO, readable: false, sendOTLP: false };

const SERVER: ILogOutput = { serviceName: 'api', destination: STDOUT_FD };

describe('logTargets', () => {
  it('writes JSON to the destination outside development', () => {
    expect(logTargets(SETTINGS, SERVER)).toEqual([{ target: 'pino/file', level: 'info', options: { destination: 1 } }]);
  });

  it('writes readable lines in development', () => {
    expect(logTargets({ ...SETTINGS, readable: true }, SERVER)).toEqual([
      {
        target: 'pino-pretty',
        level: 'info',
        options: { messageKey: 'message', singleLine: true, ignore: 'pid,hostname', destination: 1 }
      }
    ]);
  });

  it('writes readable lines of the terminal level for a command, whatever the environment', () => {
    const [target] = logTargets(SETTINGS, { serviceName: 'cli', destination: STDERR_FD, terminalLevel: LogLevelEnum.WARN });

    expect(target).toEqual(expect.objectContaining({ target: 'pino-pretty', level: 'warn' }));
  });

  it('also ships over OTLP under the service name and version, never the project or the environment', () => {
    const otlp = logTargets({ ...SETTINGS, sendOTLP: true, version: '1.2.3' }, SERVER)[1];

    expect(otlp).toEqual({
      target: 'pino-opentelemetry-transport',
      level: 'info',
      options: { resourceAttributes: { 'service.name': 'api', 'service.version': '1.2.3' } }
    });
  });

  it('leaves the version out when the build has none', () => {
    expect(logTargets({ ...SETTINGS, sendOTLP: true }, SERVER)[1]?.options).toEqual({ resourceAttributes: { 'service.name': 'api' } });
  });
});

describe('loggerLevel', () => {
  it('takes the level of the settings for a server', () => {
    expect(loggerLevel(SETTINGS, SERVER)).toBe('info');
  });

  it('takes the lower of the settings and the terminal level for a command', () => {
    expect(loggerLevel(SETTINGS, { ...SERVER, terminalLevel: LogLevelEnum.DEBUG })).toBe('debug');
    expect(loggerLevel(SETTINGS, { ...SERVER, terminalLevel: LogLevelEnum.WARN })).toBe('info');
  });
});

describe('logLevelOf', () => {
  it('takes a known level and falls back to info', () => {
    expect(logLevelOf('debug')).toBe('debug');
    expect(logLevelOf('verbose')).toBe('info');
    expect(logLevelOf(undefined)).toBe('info');
  });
});
