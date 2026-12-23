import type { IncomingMessage } from 'node:http';

/**
 * Names this machine calls itself by
 *
 * @type {readonly string[]}
 */
const LOOPBACK_HOSTS: readonly string[] = ['127.0.0.1', 'localhost', '[::1]'];

/**
 * Methods that change nothing
 *
 * @type {ReadonlySet<string>}
 */
const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * True for a request a site open in the browser of the owner may have sent. A `Host` that is not this machine is a
 * name of the site that points here (DNS rebinding); a write with an `Origin` other than the API itself is a form or a
 * script of the site. The web server, commands and tools send no `Origin`, Bull Board sends the one of the API
 *
 * @param {Pick<IncomingMessage, 'method' | 'headers'>} request
 * @param {string} appHost Address the API listens on
 *
 * @returns {boolean}
 */
export function isForeignRequest(request: Pick<IncomingMessage, 'method' | 'headers'>, appHost: string): boolean {
  const { host, origin } = request.headers;
  const hostname = URL.parse(`http://${host ?? ''}`)?.hostname;

  if (hostname === undefined || ![...LOOPBACK_HOSTS, appHost].includes(hostname)) {
    return true;
  }

  return !SAFE_METHODS.has(request.method ?? '') && origin !== undefined && origin !== `http://${host}`;
}
