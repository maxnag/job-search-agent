import type { LogLevelEnum } from '../log-level.enum.js';

/**
 * Where and as whom a process writes its lines
 */
export interface ILogOutput {
  /**
   * OpenTelemetry `service.name` of the process — the `service_name` label in Loki: `api`, `worker`, `cli`, `web`,
   * `mcp-<server>`
   *
   * @var {string}
   */
  readonly serviceName: string;

  /**
   * File descriptor the lines are written to: `STDOUT_FD` for a server, `STDERR_FD` for a command or an MCP server
   *
   * @var {number}
   */
  readonly destination: number;

  /**
   * Level of the readable lines a command prints for the person at the terminal, in any environment; the store still
   * gets the level of the settings
   *
   * @var {LogLevelEnum}
   */
  readonly terminalLevel?: LogLevelEnum;
}
