import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import type { PgDatabase } from 'drizzle-orm/pg-core';

import type * as schema from '../schema/index.js';

/**
 * Anything that runs queries against the project schema: the database or a transaction
 */
export type DatabaseExecutor = PgDatabase<NodePgQueryResultHKT, typeof schema>;
