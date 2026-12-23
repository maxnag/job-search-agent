import type { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const handleI18nRouting = vi.hoisted(() => vi.fn((request: NextRequest) => ({ request })));

vi.mock('next-intl/middleware', () => ({ default: () => handleI18nRouting }));

const { default: proxy } = await import('./proxy');

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;

/**
 * A request of the browser with the given headers
 *
 * @param {Record<string, string>} [headers]
 * @param {string} [pathname]
 *
 * @returns {NextRequest}
 */
function request(headers: Record<string, string> = {}, pathname = '/en/vacancies'): NextRequest {
  return { headers: new Headers(headers), nextUrl: { pathname } } as unknown as NextRequest;
}

describe('proxy', () => {
  beforeEach(() => {
    handleI18nRouting.mockClear();
  });

  it('gives the request a new request id, then puts the language into the address', () => {
    const sent = request();

    proxy(sent);

    expect(sent.headers.get('x-request-id')).toMatch(UUID);
    expect(handleI18nRouting).toHaveBeenCalledWith(sent);
  });

  it('replaces a request id the browser sent — the browser is not trusted with it', () => {
    const sent = request({ 'x-request-id': '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d' });

    proxy(sent);

    expect(sent.headers.get('x-request-id')).not.toBe('0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d');
  });

  it('gives each request a request id of its own', () => {
    const first = request();
    const second = request();

    proxy(first);
    proxy(second);

    expect(first.headers.get('x-request-id')).not.toBe(second.headers.get('x-request-id'));
  });

  it('gives a pasted text of the browser extension a new request id and no language', () => {
    const sent = request({ 'x-request-id': '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d' }, '/api/pasted-vacancies');
    const response = proxy(sent);

    expect(sent.headers.get('x-request-id')).toMatch(UUID);
    expect(sent.headers.get('x-request-id')).not.toBe('0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d');
    expect(response.headers.get('x-middleware-request-x-request-id')).toBe(sent.headers.get('x-request-id'));
    expect(handleI18nRouting).not.toHaveBeenCalled();
  });
});
