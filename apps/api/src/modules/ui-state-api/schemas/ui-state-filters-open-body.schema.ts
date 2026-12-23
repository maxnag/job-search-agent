import { z } from 'zod';

import { UIDeviceEnum, UIFilterPanelEnum } from '@job-agent/shared';

/**
 * Body of `PUT /api/ui-state/filters-open`: a filter panel opened or closed on a kind of screen
 */
export const uiStateFiltersOpenBodySchema = z.object({
  panel: z.enum(UIFilterPanelEnum),
  device: z.enum(UIDeviceEnum),
  opened: z.boolean()
});

/**
 * Parsed body of `PUT /api/ui-state/filters-open`
 */
export type UIStateFiltersOpenBodyType = z.output<typeof uiStateFiltersOpenBodySchema>;
