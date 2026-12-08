/**
 * Start of the first frame of a V8 stack: everything before it is the `Type: message` header that repeats the text of
 * the error
 *
 * @type {string}
 */
const FIRST_FRAME = '\n    at ';

/**
 * An error as a log line keeps it — the API and the web alike: its type, code and other own fields, and the stack
 * without the `Type: message` header. The text of the error is the message of the line already, said once
 *
 * @param {Readonly<Record<string, unknown>>} serialized The error as pino's standard serializer gives it
 *
 * @returns {Record<string, unknown>}
 */
export function logErrorFields(serialized: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const { message: _message, stack, ...fields } = serialized;

  if (typeof stack !== 'string') {
    return fields;
  }

  const firstFrame = stack.indexOf(FIRST_FRAME);

  return { ...fields, stack: firstFrame === -1 ? stack : stack.slice(firstFrame + 1) };
}
