import { z } from 'zod';

import { UIChangeTopicEnum } from '@job-agent/shared';

/**
 * Payload of a `ui_changes` notification, JSON written by the `notify_ui_change()` trigger
 */
export const uiChangePayloadSchema = z.object({
  scope: z.string().min(1),
  topic: z.enum(UIChangeTopicEnum)
});
