import type { InferSelectModel } from 'drizzle-orm';

import type { sourceCandidates } from '@job-agent/db';

/**
 * A row of `source_candidates`
 */
export type SourceCandidateRowType = InferSelectModel<typeof sourceCandidates>;
