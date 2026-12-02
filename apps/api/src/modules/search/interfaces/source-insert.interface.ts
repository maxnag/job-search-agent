import type { InferInsertModel } from 'drizzle-orm';

import type { sources } from '@job-agent/db';

/**
 * A new row of `sources`
 */
export type SourceInsertType = InferInsertModel<typeof sources>;
