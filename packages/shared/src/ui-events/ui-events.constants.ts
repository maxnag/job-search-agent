/**
 * Postgres channel the triggers notify of a changed table
 *
 * @type {string}
 */
export const UI_CHANGE_CHANNEL = 'ui_changes';

/**
 * Scope of every change while the application has one user — its owner
 *
 * @type {string}
 */
export const UI_CHANGE_OWNER_SCOPE = 'owner';

/**
 * Name of the server-sent event that carries a change
 *
 * @type {string}
 */
export const UI_CHANGE_EVENT = 'change';

/**
 * Name of the server-sent event that only keeps the connection open
 *
 * @type {string}
 */
export const UI_HEARTBEAT_EVENT = 'heartbeat';
