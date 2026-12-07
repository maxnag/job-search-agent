/**
 * Name of the lock the tabs of a browser compete for: the tab that holds it keeps the one stream of the browser
 *
 * @type {string}
 */
export const LIVE_UPDATES_LOCK = 'jsa-live-updates';

/**
 * Name of the channel the tab with the stream passes the changes on to the other tabs by
 *
 * @type {string}
 */
export const LIVE_UPDATES_CHANNEL = 'jsa-live-updates';

/**
 * Address of the stream of data changes
 *
 * @type {string}
 */
export const LIVE_UPDATES_STREAM_PATH = '/api/events';

/**
 * Pause before the stream is opened again after the web refused it (the API is down), in milliseconds — a lost
 * connection the browser opens again by itself
 *
 * @type {number}
 */
export const LIVE_UPDATES_RETRY_MS = 5000;

/**
 * Shortest pause between two refreshes of a page, in milliseconds: a burst of changes refreshes it at its start and
 * once more at its end
 *
 * @type {number}
 */
export const LIVE_UPDATES_REFRESH_GAP_MS = 1000;
