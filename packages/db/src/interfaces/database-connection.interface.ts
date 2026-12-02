import type { Pool } from 'pg';

import type { Database } from './database.interface.js';

/**
 * Options of a database connection
 */
export interface IDatabaseConnectionOptions {
  /**
   * Postgres connection string
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * How long to wait for a connection from the pool
   *
   * @var {number}
   */
  readonly connectionTimeoutMs: number;
}

/**
 * An open database: the Drizzle client and the pool behind it
 */
export interface IDatabaseConnection {
  /**
   * Drizzle client
   *
   * @var {Database}
   */
  readonly db: Database;

  /**
   * Pool of `pg` connections, closed with `pool.end()`
   *
   * @var {Pool}
   */
  readonly pool: Pool;
}
