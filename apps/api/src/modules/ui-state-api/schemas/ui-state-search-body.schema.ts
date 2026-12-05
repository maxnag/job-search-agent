import { z } from 'zod';

import { UIStatePageEnum } from '@job-agent/shared';

/**
 * Longest query of a list taken — every filter of the longest list set, with room to spare
 *
 * @type {number}
 */
const QUERY_MAX_LENGTH = 2000;

/**
 * Body of `PUT /api/ui-state/search`: the query of a list the owner chose, without `?`; empty for the defaults
 */
export const uiStateSearchBodySchema = z.object({
  page: z.enum(UIStatePageEnum),
  query: z
    .string()
    .max(QUERY_MAX_LENGTH)
    .refine(query => !query.startsWith('?') && !query.includes('#'), { message: 'query is not the query of an address' })
});

/**
 * Parsed body of `PUT /api/ui-state/search`
 */
export type UIStateSearchBodyType = z.output<typeof uiStateSearchBodySchema>;
