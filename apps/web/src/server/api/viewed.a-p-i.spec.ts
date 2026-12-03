import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ViewedKindEnum } from '@job-agent/shared';

import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { viewedAPI } from './viewed.a-p-i';

describe('viewedAPI', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('posts the record', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await viewedAPI.mark({ kind: ViewedKindEnum.COMPANY, key: 'acme' });

    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(url).toEqual(new URL('http://127.0.0.1:3000/api/viewed'));
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('{"kind":"company","key":"acme"}');
  });

  it('answers API_ERROR when the API refuses it', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 400 }));

    await expect(viewedAPI.mark({ kind: ViewedKindEnum.COMPANY, key: 'acme' })).rejects.toMatchObject({ code: APIErrorCodeEnum.API_ERROR });
  });
});
