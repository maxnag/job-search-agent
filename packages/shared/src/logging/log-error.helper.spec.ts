import { describe, expect, it } from 'vitest';

import { logErrorFields } from './log-error.helper.js';

const STACK = 'Error: ENOENT: no such file\n    at open (node:internal/fs/promises:1:1)\n    at readFile (node:internal/fs/promises:2:2)';

describe('logErrorFields', () => {
  it('keeps the text of the error out — it is the message of the line', () => {
    expect(logErrorFields({ type: 'Error', message: 'ENOENT: no such file', stack: STACK })).not.toHaveProperty('message');
  });

  it('keeps the frames of the stack without the header that repeats the text', () => {
    expect(logErrorFields({ type: 'Error', message: 'ENOENT: no such file', stack: STACK }).stack).toBe(
      '    at open (node:internal/fs/promises:1:1)\n    at readFile (node:internal/fs/promises:2:2)'
    );
  });

  it('keeps a stack that has no frames as it is', () => {
    expect(logErrorFields({ type: 'Error', message: 'boom', stack: 'Error: boom' }).stack).toBe('Error: boom');
  });

  it('keeps the type, the code and the other fields of the error', () => {
    expect(logErrorFields({ type: 'Error', message: 'boom', stack: STACK, code: 'ENOENT' })).toMatchObject({
      type: 'Error',
      code: 'ENOENT'
    });
  });

  it('gives an error without a stack its other fields only', () => {
    expect(logErrorFields({ type: 'Error', message: 'boom', code: 'ENOENT' })).toEqual({ type: 'Error', code: 'ENOENT' });
  });
});
