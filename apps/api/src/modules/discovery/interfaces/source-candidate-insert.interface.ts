import type { InferInsertModel } from 'drizzle-orm';

import type { sourceCandidates } from '@job-agent/db';

/**
 * A new or re-checked row of `source_candidates`
 */
export type SourceCandidateInsertType = InferInsertModel<typeof sourceCandidates>;
