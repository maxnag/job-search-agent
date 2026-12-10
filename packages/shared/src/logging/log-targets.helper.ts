import type { ILogOutput } from './interfaces/log-output.interface.js';
import type { ILogSettings } from './interfaces/log-settings.interface.js';
import type { ILogTarget } from './interfaces/log-target.interface.js';
import { LogLevelEnum } from './log-level.enum.js';
import { LOG_MESSAGE_KEY } from './log.constants.js';

/**
 * A pino-pretty target: one readable line each, without the process id and host
 *
 * @param {LogLevelEnum} level
 * @param {number} destination
 *
 * @returns {ILogTarget}
 */
function readableTarget(level: LogLevelEnum, destination: number): ILogTarget {
  return {
    target: 'pino-pretty',
    level,
    options: { messageKey: LOG_MESSAGE_KEY, singleLine: true, ignore: 'pid,hostname', destination }
  };
}

/**
 * Where the lines go: one readable line each in local development or for a command at the terminal, JSON otherwise,
 * both to the descriptor of the output; with an OTLP endpoint also to the store, under the service name of the output.
 * The exporter reads the endpoint, its headers and the other resource attributes from the environment
 *
 * @param {ILogSettings} settings
 * @param {ILogOutput} output
 *
 * @returns {ILogTarget[]}
 */
export function logTargets(settings: ILogSettings, output: ILogOutput): ILogTarget[] {
  const { level, readable, sendOTLP, version } = settings;
  const { destination, serviceName, terminalLevel } = output;
  const targets: ILogTarget[] = [];

  if (terminalLevel !== undefined) {
    targets.push(readableTarget(terminalLevel, destination));
  } else if (readable) {
    targets.push(readableTarget(level, destination));
  } else {
    targets.push({ target: 'pino/file', level, options: { destination } });
  }

  if (sendOTLP) {
    targets.push({
      target: 'pino-opentelemetry-transport',
      level,
      options: {
        resourceAttributes: { 'service.name': serviceName, ...(version === undefined ? {} : { 'service.version': version }) }
      }
    });
  }

  return targets;
}

/**
 * Level of the logger itself: it lets through only what its own level allows, so it takes the lowest of its targets
 *
 * @param {ILogSettings} settings
 * @param {ILogOutput} output
 *
 * @returns {LogLevelEnum}
 */
export function loggerLevel(settings: ILogSettings, output: ILogOutput): LogLevelEnum {
  const { terminalLevel } = output;

  if (terminalLevel === undefined) {
    return settings.level;
  }

  const order = Object.values(LogLevelEnum);

  return order.indexOf(settings.level) <= order.indexOf(terminalLevel) ? settings.level : terminalLevel;
}

/**
 * The level `LOG_LEVEL` names, `info` when it names none
 *
 * @param {string | undefined} value
 *
 * @returns {LogLevelEnum}
 */
export function logLevelOf(value: string | undefined): LogLevelEnum {
  return Object.values(LogLevelEnum).find(level => level === value) ?? LogLevelEnum.INFO;
}
