import 'server-only';

/**
 * Names this machine calls itself by
 *
 * @type {readonly string[]}
 */
const LOOPBACK_HOSTS: readonly string[] = ['127.0.0.1', 'localhost', '[::1]'];

/**
 * True for a `Host` that is not a name of the web UI: the domain of another site that points to this machine
 * (DNS rebinding), whose script would read the pages as its own. The port is not compared
 *
 * @param {string | null} host
 * @param {readonly string[]} allowedHosts Names besides the loopback, in lower case
 *
 * @returns {boolean}
 */
export function isForeignHost(host: string | null, allowedHosts: readonly string[]): boolean {
  const hostname = URL.parse(`http://${host ?? ''}`)?.hostname;

  return hostname === undefined || ![...LOOPBACK_HOSTS, ...allowedHosts].includes(hostname);
}
