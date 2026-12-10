/**
 * Start of the first frame of a V8 stack: everything before it is the `Type: message` header that repeats the text of
 * the error
 *
 * @type {string}
 */
const FIRST_FRAME = '\n    at ';

/**
 * Field pino and pino-http put an error under
 *
 * @type {string}
 */
const ERROR_KEY = 'err';

/**
 * Type of an error: its `name`, or the name of its class when a subclass left `name` as `Error`. A bundle that
 * shortens class names keeps `name`
 *
 * @param {Error} error
 *
 * @returns {string}
 */
function exceptionTypeOf(error: Error): string {
  return error.name !== 'Error' || error.constructor.name === '' ? error.name : error.constructor.name;
}

/**
 * The fields of an error on a log line: type, stack without its `Type: message` header and code. Nothing else of the
 * error enters the line: an HTTP or SDK error carries headers, keys and bodies. The text of the error is the
 * `message` of the line
 *
 * @param {unknown} error
 *
 * @returns {Record<string, unknown>}
 */
export function logErrorFields(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) {
    return { exception_type: typeof error };
  }

  const fields: Record<string, unknown> = { exception_type: exceptionTypeOf(error) };
  const { stack } = error;
  const code: unknown = (error as Error & { code?: unknown }).code;

  if (typeof stack === 'string') {
    const firstFrame = stack.indexOf(FIRST_FRAME);

    fields['exception_stacktrace'] = firstFrame === -1 ? stack : stack.slice(firstFrame + 1);
  }

  if (typeof code === 'string' || typeof code === 'number') {
    fields['error_code'] = String(code);
  }

  return fields;
}

/**
 * pino `formatters.log`: a line that carries an error under `err` gets its fields at the top instead. pino itself makes
 * the text of the error the message of a line that has none
 *
 * @param {Record<string, unknown>} line
 *
 * @returns {Record<string, unknown>}
 */
export function withErrorFields(line: Record<string, unknown>): Record<string, unknown> {
  if (!(ERROR_KEY in line)) {
    return line;
  }

  const { [ERROR_KEY]: error, ...rest } = line;

  return { ...rest, ...logErrorFields(error) };
}
