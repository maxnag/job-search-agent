/**
 * Field of a log line that holds the message — the one Nest's `Logger` fills
 *
 * @type {string}
 */
export const LOG_MESSAGE_KEY = 'message';

/**
 * Field of a log line that holds the request id; a field, never a Loki label
 *
 * @type {string}
 */
export const LOG_REQUEST_ID_KEY = 'request_id';

/**
 * HTTP header that carries the request id of a chain: a caller sends it, the server answers with it
 *
 * @type {string}
 */
export const REQUEST_ID_HEADER = 'x-request-id';

/**
 * Cookie the proxy of a web application sets to the request id of the page, so that an error of the browser names it
 *
 * @type {string}
 */
export const REQUEST_ID_COOKIE = 'request_id';

/**
 * `context` of the line that closes an HTTP request
 *
 * @type {string}
 */
export const HTTP_CONTEXT = 'HTTP';

/**
 * `context` of an audit line
 *
 * @type {string}
 */
export const AUDIT_CONTEXT = 'Audit';

/**
 * `http_route` of a request no route of the application matched: a scanner's path never becomes a value
 *
 * @type {string}
 */
export const UNMATCHED_ROUTE = 'unmatched';

/**
 * File descriptor of stdout — where a server writes its lines
 *
 * @type {number}
 */
export const STDOUT_FD = 1;

/**
 * File descriptor of stderr — where a command and an MCP server write their lines: their stdout carries the result
 * or the protocol
 *
 * @type {number}
 */
export const STDERR_FD = 2;

/**
 * Names of the fields that hold a secret: a logger replaces them, at the top of a line and one level down
 *
 * @type {readonly string[]}
 */
export const LOG_SECRET_FIELDS: readonly string[] = [
  'authorization',
  'cookie',
  'password',
  'token',
  'accessToken',
  'access_token',
  'refreshToken',
  'refresh_token',
  'apiKey',
  'api_key',
  'secret'
];

/**
 * Value a secret field is replaced with
 *
 * @type {string}
 */
export const LOG_REDACTED = '[Redacted]';

/**
 * Paths pino replaces with `[Redacted]` before a line leaves the process
 *
 * @type {readonly string[]}
 */
export const LOG_REDACT_PATHS: readonly string[] = LOG_SECRET_FIELDS.flatMap(field => [field, `*.${field}`]);
