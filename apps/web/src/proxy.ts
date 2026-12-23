import createMiddleware from 'next-intl/middleware';
import { type NextRequest, NextResponse } from 'next/server';

import { REQUEST_ID_HEADER } from '@job-agent/shared';

import { routing } from './i18n/routing';
import { webEnv } from './server/env';
import { isForeignHost } from './server/foreign-host.helper';
import { requestLogger } from './server/logger';

/**
 * Puts the language into the address: `/` and an address without a language go to the language of the cookie or of
 * the browser, `en` otherwise
 */
const handleI18nRouting = createMiddleware(routing);

/**
 * Addresses without a language: the routes of `/api` and files
 *
 * @type {RegExp}
 */
const NO_LANGUAGE_PATH = /(?:^\/api)|\./;

/**
 * What a refused request reads — the owner who opened the web UI by a new name learns where to add it
 *
 * @type {string}
 */
const FOREIGN_HOST_TEXT = 'This name is not allowed. The names the web UI answers to are in WEB_ALLOWED_HOSTS';

/**
 * Starts the chain of a request of a page, a Server Action or a route of `/api`: a new request id the server reads from
 * `headers()` and sends on to the API — one the browser sent is replaced, the browser is not trusted with it. A request
 * under a foreign `Host` is refused before anything is read. Then puts the language into the address of a page
 *
 * @param {NextRequest} request
 *
 * @returns {NextResponse}
 */
export default function proxy(request: NextRequest): NextResponse {
  const requestId = crypto.randomUUID();

  if (isForeignHost(request.headers.get('host'), webEnv.WEB_ALLOWED_HOSTS)) {
    requestLogger('Proxy', requestId).warn({ message: 'Request under a foreign host refused', http_request_method: request.method });

    return new NextResponse(FOREIGN_HOST_TEXT, { status: 403 });
  }

  request.headers.set(REQUEST_ID_HEADER, requestId);

  if (NO_LANGUAGE_PATH.test(request.nextUrl.pathname)) {
    return NextResponse.next({ request: { headers: request.headers } });
  }

  return handleI18nRouting(request);
}

/**
 * Addresses the proxy runs on: everything except Next internals. An address with a dot is not left out — the key of a
 * company may have one. Next reads the list at build time, so it holds literals only
 *
 * @type {{ matcher: string[] }}
 */
export const config = {
  matcher: ['/((?!_next/|_vercel/).*)']
};
