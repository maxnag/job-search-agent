import createMiddleware from 'next-intl/middleware';
import type { NextRequest, NextResponse } from 'next/server';

import { REQUEST_ID_HEADER } from '@job-agent/shared';

import { routing } from './i18n/routing';

/**
 * Puts the language into the address: `/` and an address without a language go to the language of the cookie or of
 * the browser, `en` otherwise
 */
const handleI18nRouting = createMiddleware(routing);

/**
 * Starts the chain of a request of a page or a Server Action: a new request id the server reads from `headers()` and
 * sends on to the API — one the browser sent is replaced, the browser is not trusted with it. Then puts the language
 * into the address
 *
 * @param {NextRequest} request
 *
 * @returns {NextResponse}
 */
export default function proxy(request: NextRequest): NextResponse {
  request.headers.set(REQUEST_ID_HEADER, crypto.randomUUID());

  return handleI18nRouting(request);
}

/**
 * Addresses the proxy runs on: everything except Next internals and files
 *
 * @type {{ matcher: string }}
 */
export const config = {
  matcher: '/((?!api|_next|_vercel|.*\\..*).*)'
};
