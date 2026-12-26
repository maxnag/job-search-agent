import { describe, expect, it } from 'vitest';

import { boardErrorCode } from './board-error-code.helper.js';

describe('boardErrorCode', () => {
  it('takes the code a message starts with, never the rest of it', () => {
    expect(boardErrorCode(new Error('ATS_RESPONSE_INVALID: Lever site northwind'))).toBe('ATS_RESPONSE_INVALID');
  });

  it.each([new Error('socket hang up'), 'text', undefined])('names an error without a code UNKNOWN: %s', error => {
    expect(boardErrorCode(error)).toBe('UNKNOWN');
  });
});
