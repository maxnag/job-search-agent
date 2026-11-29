import { z } from 'zod';

import { ApplicationChannelEnum } from '@job-agent/shared';

/**
 * Body of `PATCH /api/applications/:id`: how the application was sent
 */
export const applicationChannelBodySchema = z.object({
  channel: z.enum(ApplicationChannelEnum)
});

/**
 * Parsed body of `PATCH /api/applications/:id`
 */
export type ApplicationChannelBodyType = z.output<typeof applicationChannelBodySchema>;
