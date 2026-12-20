import type { JobType } from 'bullmq';

/**
 * States of the jobs read; the completed ones are left out — only the last of them are kept, so their number says
 * nothing
 *
 * @type {readonly ['waiting', 'prioritized', 'active', 'delayed', 'failed']}
 */
export const QUEUE_STATES = ['waiting', 'prioritized', 'active', 'delayed', 'failed'] as const satisfies readonly JobType[];
