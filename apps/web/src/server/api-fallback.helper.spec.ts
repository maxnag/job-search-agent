import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TEST_REQUEST_ID, testLogger } from '../../test/server-logger.mock';
import { APIClientError } from './a-p-i-client.error';
import { APIErrorCodeEnum } from './a-p-i-error-code.enum';
import { errorByAPICode, onAPIError } from './api-fallback.helper';

describe('onAPIError', () => {
  beforeEach(() => {});

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gives the answer of the request', async () => {
    await expect(
      onAPIError(
        { message: 'not saved' },
        () => 'fallback',
        async () => Promise.resolve('saved')
      )
    ).resolves.toBe('saved');
    expect(testLogger.warn).not.toHaveBeenCalled();
  });

  it('warns with the codes and gives the fallback when the API fails', async () => {
    const error = new APIClientError(APIErrorCodeEnum.API_ERROR, 'refused', undefined, 'SOURCE_URL_INVALID');
    const fallback = vi.fn(() => 'fallback');

    await expect(onAPIError({ message: 'Source not added', sourceId: 3 }, fallback, async () => Promise.reject(error))).resolves.toBe(
      'fallback'
    );
    expect(fallback).toHaveBeenCalledWith(error, TEST_REQUEST_ID);
    expect(testLogger.warn).toHaveBeenCalledWith({
      message: 'Source not added',
      sourceId: 3,
      code: 'API_ERROR',
      apiCode: 'SOURCE_URL_INVALID'
    });
  });

  it('throws any other error on', async () => {
    await expect(
      onAPIError(
        { message: 'not saved' },
        () => 'fallback',
        async () => Promise.reject(new Error('bug'))
      )
    ).rejects.toThrow('bug');
  });
});

describe('errorByAPICode', () => {
  const errors = { SOURCE_URL_INVALID: 'url_invalid' };

  it('gives the error the code maps to', () => {
    expect(errorByAPICode(errors, new APIClientError(APIErrorCodeEnum.API_ERROR, 'x', undefined, 'SOURCE_URL_INVALID'), 'failed')).toBe(
      'url_invalid'
    );
  });

  it('gives the general error for an unknown code or none', () => {
    expect(errorByAPICode(errors, new APIClientError(APIErrorCodeEnum.API_ERROR, 'x', undefined, 'OTHER'), 'failed')).toBe('failed');
    expect(errorByAPICode(errors, new APIClientError(APIErrorCodeEnum.API_TIMEOUT, 'x'), 'failed')).toBe('failed');
  });
});
