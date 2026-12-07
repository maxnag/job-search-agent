import 'server-only';

import packageJSON from '../../package.json';

/**
 * Version of the web UI — release-please bumps it in `apps/web/package.json`
 *
 * @type {string}
 */
export const WEB_VERSION: string = packageJSON.version;
