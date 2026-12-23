import createMiddleware from 'next-intl/middleware';
import { type NextRequest, NextResponse } from 'next/server';

import { REQUEST_ID_HEADER } from '@job-agent/shared';

import { routing } from './i18n/routing';

/**
 * Puts the language into the address: `/` and an address without a language go to the language of the cookie or of
 * the browser, `en` otherwise
 */
const handleI18nRouting = createMiddleware(routing);

/**
 * Address the browser extension sends a pasted text to: it has no language, only the request id
 *
 * @type {string}
 */
const PASTED_VACANCIES_PATH = '/api/pasted-vacancies';

/**
 * Starts the chain of a request of a page, a Server Action or the browser extension: a new request id the server reads from `headers()` and
 * sends on to the API — one the browser sent is replaced, the browser is not trusted with it. Then puts the language
 * into the address
 *
 * @param {NextRequest} request
 *
 * @returns {NextResponse}
 */
export default function proxy(request: NextRequest): NextResponse {
  request.headers.set(REQUEST_ID_HEADER, crypto.randomUUID());

  if (request.nextUrl.pathname === PASTED_VACANCIES_PATH) {
    return NextResponse.next({ request: { headers: request.headers } });
  }

  return handleI18nRouting(request);
}

/**
 * Addresses the proxy runs on: everything except Next internals, files and the routes of `/api` other than the one of
 * the browser extension. Next reads the list at build time, so it holds literals only
 *
 * @type {{ matcher: string[] }}
 */
export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)', '/api/pasted-vacancies']
};
