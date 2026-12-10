import type { IncomingMessage, ServerResponse } from 'node:http';

import { describe, expect, it, vi } from 'vitest';

import { assignRequestId, isUnlogged, requestLevel, requestLine, requestMessage } from './http-request-line.helper.js';

const SENT = '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d';

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;

/**
 * A request Express routed: the prefix of its router and the route that answered it
 *
 * @param {Record<string, unknown>} fields
 *
 * @returns {IncomingMessage}
 */
function request(fields: Record<string, unknown>): IncomingMessage {
  return { method: 'GET', headers: {}, ...fields } as unknown as IncomingMessage;
}

/**
 * A response with the given status
 *
 * @param {number} statusCode
 *
 * @returns {ServerResponse}
 */
function response(statusCode: number): ServerResponse {
  return { statusCode, setHeader: vi.fn() } as unknown as ServerResponse;
}

const VACANCY = request({ baseUrl: '/api', route: { path: '/vacancies/:id', methods: { get: true } } });

describe('requestLine', () => {
  it('keeps the method, the route template, the status and the duration only', () => {
    expect(requestLine(VACANCY, response(200), 7)).toEqual({
      context: 'HTTP',
      http_request_method: 'GET',
      http_route: '/api/vacancies/:id',
      http_response_status_code: 200,
      duration_ms: 7
    });
  });

  it.each([
    ['no route at all', request({})],
    ['a catch-all of every method', request({ route: { path: '*', methods: { _all: true } } })],
    ['a route of several methods', request({ route: { path: '/x', methods: { get: true, post: true } } })]
  ])('names a request with %s unmatched, never its path', (_case, unmatched) => {
    expect(requestLine(unmatched, response(404), 1)).toMatchObject({ http_route: 'unmatched' });
  });

  it('takes a route without a router prefix as it is', () => {
    expect(requestLine(request({ route: { path: '/health', methods: { get: true } } }), response(200), 1)).toMatchObject({
      http_route: '/health'
    });
  });
});

describe('requestMessage', () => {
  it('says the method, the route template and the status', () => {
    expect(requestMessage(VACANCY, response(404))).toBe('GET /api/vacancies/:id 404');
  });
});

describe('requestLevel', () => {
  it.each([
    [200, 'info'],
    [404, 'info'],
    [429, 'warn'],
    [503, 'warn'],
    [500, 'error'],
    [502, 'error']
  ])('logs a %s response as %s', (statusCode, level) => {
    expect(requestLevel(VACANCY, response(statusCode))).toBe(level);
  });

  it('logs a request that threw as an error, whatever the status', () => {
    expect(requestLevel(VACANCY, response(200), new Error('boom'))).toBe('error');
  });
});

describe('assignRequestId', () => {
  it('takes the UUID the caller sent and answers with it', () => {
    const answer = response(200);

    expect(assignRequestId(request({ headers: { 'x-request-id': SENT } }), answer)).toBe(SENT);
    expect(answer.setHeader).toHaveBeenCalledWith('x-request-id', SENT);
  });

  it.each([
    ['nothing', undefined],
    ['text that is not a UUID', 'not-a-uuid'],
    ['a UUID with more around it', `${SENT}-x`],
    ['a repeated header', [SENT, SENT]]
  ])('starts a new request id when the caller sent %s, and answers with it', (_case, sent) => {
    const answer = response(200);
    const requestId = assignRequestId(request({ headers: sent === undefined ? {} : { 'x-request-id': sent } }), answer);

    expect(requestId).toMatch(UUID);
    expect(requestId).not.toBe(SENT);
    expect(answer.setHeader).toHaveBeenCalledWith('x-request-id', requestId);
  });
});

describe('isUnlogged', () => {
  const UNLOGGED = ['/health', '/api/events', '/queues'];

  it.each(['/health', '/health?probe=1', '/api/events', '/queues', '/queues/', '/queues/api/queues?activeQueue=search'])(
    'writes no line for %s',
    url => {
      expect(isUnlogged(url, UNLOGGED)).toBe(true);
    }
  );

  it.each(['/queuesX', '/api/vacancies?page=2', undefined])('writes a line for %s', url => {
    expect(isUnlogged(url, UNLOGGED)).toBe(false);
  });
});
