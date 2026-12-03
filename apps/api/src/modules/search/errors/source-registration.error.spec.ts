import { describe, expect, it } from 'vitest';

import { SourceRegistrationErrorCodeEnum } from '../enums/source-registration-error-code.enum.js';
import { SourceRegistrationError } from './source-registration.error.js';

describe('SourceRegistrationError', () => {
  it('carries its code, the sentence and the cause, its message starts with the code', () => {
    const cause = new Error('timeout');
    const error = new SourceRegistrationError(SourceRegistrationErrorCodeEnum.SOURCE_PAGE_UNREADABLE, 'the site did not answer', { cause });

    expect(error.name).toBe('SourceRegistrationError');
    expect(error.code).toBe('SOURCE_PAGE_UNREADABLE');
    expect(error.detail).toBe('the site did not answer');
    expect(error.message).toBe('SOURCE_PAGE_UNREADABLE: the site did not answer');
    expect(error.cause).toBe(cause);
  });
});
