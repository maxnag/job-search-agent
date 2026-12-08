/**
 * OpenTelemetry `service.name` of each process of the project — the `service_name` label of its lines in Loki. An MCP
 * server is named `mcp-<server>` from its own name
 */
export enum LogServiceNameEnum {
  API = 'api',
  CLI = 'cli',
  WEB = 'web'
}
