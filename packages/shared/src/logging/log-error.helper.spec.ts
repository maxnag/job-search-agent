import { describe, expect, it } from 'vitest';

import { logErrorFields, withErrorFields } from './log-error.helper.js';

const STACK = 'Error: ENOENT: no such file\n    at open (node:internal/fs/promises:1:1)\n    at readFile (node:internal/fs/promises:2:2)';

/**
 * An error whose subclass left `name` as `Error`
 */
class StoreError extends Error {}

/**
 * An error with the given stack and code
 *
 * @param {string | undefined} stack
 * @param {unknown} code
 *
 * @returns {Error}
 */
function errorWith(stack: string | undefined, code?: unknown): Error {
  const error = new Error('ENOENT: no such file') as Error & { code?: unknown };

  error.stack = stack;

  if (code !== undefined) {
    error.code = code;
  }

  return error;
}

describe('logErrorFields', () => {
  it('keeps the frames of the stack without the header that repeats the text', () => {
    expect(logErrorFields(errorWith(STACK))).toEqual({
      exception_type: 'Error',
      exception_stacktrace: '    at open (node:internal/fs/promises:1:1)\n    at readFile (node:internal/fs/promises:2:2)'
    });
  });

  it('keeps a stack that has no frames as it is', () => {
    expect(logErrorFields(errorWith('Error: boom')).exception_stacktrace).toBe('Error: boom');
  });

  it('gives an error without a stack its type only', () => {
    expect(logErrorFields(errorWith(undefined))).toEqual({ exception_type: 'Error' });
  });

  it('keeps a string or a number code as a string, nothing else of the error', () => {
    expect(logErrorFields(errorWith(undefined, 'ENOENT')).error_code).toBe('ENOENT');
    expect(logErrorFields(errorWith(undefined, 429)).error_code).toBe('429');
    expect(logErrorFields(errorWith(undefined, { status: 429 }))).not.toHaveProperty('error_code');
  });

  it('types an error by its name, or by its class when the name is Error', () => {
    const named = new Error('boom');

    named.name = 'TimeoutError';

    expect(logErrorFields(named).exception_type).toBe('TimeoutError');
    expect(logErrorFields(new StoreError('boom')).exception_type).toBe('StoreError');
  });

  it('types a thrown value that is not an error by its typeof', () => {
    expect(logErrorFields('boom')).toEqual({ exception_type: 'string' });
  });
});

describe('withErrorFields', () => {
  it('puts the fields of the error at the top of the line instead of err', () => {
    expect(withErrorFields({ message: 'failed', err: errorWith(undefined, 'ENOENT') })).toEqual({
      message: 'failed',
      exception_type: 'Error',
      error_code: 'ENOENT'
    });
  });

  it('leaves a line without an error as it is', () => {
    const line = { message: 'done' };

    expect(withErrorFields(line)).toBe(line);
  });
});
