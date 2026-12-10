import { describe, expect, it } from 'vitest';

import { isRequestId, requestIdFrom } from './request-id.helper.js';

const REQUEST_ID = '0b7f2c3e-9a41-4d6b-8c2e-5f1a7d3b9e60';

describe('isRequestId', () => {
  it('takes a UUID only', () => {
    expect(isRequestId(REQUEST_ID)).toBe(true);
    expect(isRequestId('abc')).toBe(false);
    expect(isRequestId(42)).toBe(false);
    expect(isRequestId(undefined)).toBe(false);
  });
});

describe('requestIdFrom', () => {
  it('keeps the UUID a caller sent', () => {
    expect(requestIdFrom(REQUEST_ID)).toBe(REQUEST_ID);
  });

  it('makes a new UUID for a value of another shape', () => {
    const requestId = requestIdFrom(['abc']);

    expect(isRequestId(requestId)).toBe(true);
  });
});
