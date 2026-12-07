import type { Client } from 'pg';

/**
 * A single `pg` connection that listens to notifications: `connect()`, `query('LISTEN …')`, `on('notification')`,
 * `end()`
 */
export type DatabaseListener = Client;
