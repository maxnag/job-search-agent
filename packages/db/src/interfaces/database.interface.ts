import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type * as schema from '../schema/index.js';

/**
 * Drizzle database bound to the project schema
 */
export type Database = NodePgDatabase<typeof schema>;
