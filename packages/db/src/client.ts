import { drizzle } from 'drizzle-orm/node-postgres';
import { Client, Pool } from 'pg';

import type { IDatabaseConnection, IDatabaseConnectionOptions } from './interfaces/database-connection.interface.js';
import type { DatabaseListener } from './interfaces/database-listener.interface.js';
import * as schema from './schema/index.js';

/**
 * Open a pool of Postgres connections and bind Drizzle to it
 *
 * @param {IDatabaseConnectionOptions} options
 *
 * @returns {IDatabaseConnection}
 */
export function createDatabaseConnection(options: IDatabaseConnectionOptions): IDatabaseConnection {
  const pool = new Pool({
    connectionString: options.url,
    connectionTimeoutMillis: options.connectionTimeoutMs
  });

  return { db: drizzle({ client: pool, schema }), pool };
}

/**
 * A single Postgres connection outside the pool, not yet connected — for `LISTEN`, which holds its connection for
 * the life of the application
 *
 * @param {IDatabaseConnectionOptions} options
 *
 * @returns {DatabaseListener}
 */
export function createDatabaseListener(options: IDatabaseConnectionOptions): DatabaseListener {
  return new Client({ connectionString: options.url, connectionTimeoutMillis: options.connectionTimeoutMs });
}
