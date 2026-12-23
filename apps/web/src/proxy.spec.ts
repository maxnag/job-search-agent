import type { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const handleI18nRouting = vi.hoisted(() => vi.fn((request: NextRequest) => ({ request })));
const warn = vi.hoisted(() => vi.fn());

vi.mock('next-intl/middleware', () => ({ default: () => handleI18nRouting }));
vi.mock('./server/env', () => ({ webEnv: { WEB_ALLOWED_HOSTS: ['mac.tailnet.example'] } }));
vi.mock('./server/logger', () => ({ requestLogger: () => ({ warn }) }));

const { config, default: proxy } = await import('./proxy');

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;

/**
 * A request of the browser to the loopback, with the given headers
 *
 * @param {Record<string, string>} [headers]
 * @param {string} [pathname]
 *
 * @returns {NextRequest}
 */
function request(headers: Record<string, string> = {}, pathname = '/en/vacancies'): NextRequest {
  return { headers: new Headers({ host: '127.0.0.1:3001', ...headers }), method: 'GET', nextUrl: { pathname } } as unknown as NextRequest;
}

describe('proxy', () => {
  beforeEach(() => {
    handleI18nRouting.mockClear();
    warn.mockClear();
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

  it.each(['/api/events', '/api/resume-files/1', '/icon.svg', '/en/companies/site.example'])(
    'gives %s a request id and no language',
    pathname => {
      const sent = request({}, pathname);

      expect(proxy(sent).status).toBe(200);
      expect(sent.headers.get('x-request-id')).toMatch(UUID);
      expect(handleI18nRouting).not.toHaveBeenCalled();
    }
  );

  it.each(['/en/vacancies', '/en/companies/site.example', '/api/events', '/api/resume-files/1', '/api/pasted-vacancies'])(
    'refuses %s under a foreign host',
    pathname => {
      const response = proxy(request({ host: 'site.example:3001' }, pathname));

      expect(response.status).toBe(403);
      expect(warn).toHaveBeenCalledWith({ message: 'Request under a foreign host refused', http_request_method: 'GET' });
      expect(handleI18nRouting).not.toHaveBeenCalled();
    }
  );

  it('does not trust the host a proxy header names', () => {
    expect(proxy(request({ host: 'site.example:3001', 'x-forwarded-host': '127.0.0.1:3001' })).status).toBe(403);
  });

  it('answers to an allowed name', () => {
    proxy(request({ host: 'mac.tailnet.example' }));

    expect(handleI18nRouting).toHaveBeenCalledOnce();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('config', () => {
  const matcher = new RegExp(`^${config.matcher[0]}$`);

  it.each(['/', '/en/vacancies', '/en/companies/site.example', '/api/events', '/api/resume-files/1'])('runs the proxy on %s', pathname => {
    expect(matcher.test(pathname)).toBe(true);
  });

  it('leaves out the internals of Next', () => {
    expect(matcher.test('/_next/static/chunks/main.js')).toBe(false);
  });
});
