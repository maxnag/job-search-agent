import { drizzle } from 'drizzle-orm/node-postgres';
import { Client, Pool } from 'pg';

import type { IDatabaseConnection, IDatabaseConnectionOptions } from './interfaces/database-connection.interface.js';
import type { DatabaseListener } from './interfaces/database-listener.interface.js';
import * as schema from './schema/index.js';

/**
 * Open a pool of Postgres connections and bind Drizzle to it. When Postgres closes idle connections, the pool drops them
 * and opens new ones for the next queries
 *
 * @param {IDatabaseConnectionOptions} options
 * @param {(error: Error) => void} [onLost] Called once per outage, with the error of the first lost connection
 *
 * @returns {IDatabaseConnection}
 */
export function createDatabaseConnection(options: IDatabaseConnectionOptions, onLost?: (error: Error) => void): IDatabaseConnection {
  const pool = new Pool({
    connectionString: options.url,
    connectionTimeoutMillis: options.connectionTimeoutMs
  });
  let isLost = false;

  /** Without a listener Node.js ends the process on the error of an idle connection */
  pool.on('error', (error: Error) => {
    if (!isLost) {
      isLost = true;
      onLost?.(error);
    }
  });

  pool.on('connect', () => {
    isLost = false;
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
