import { z } from 'zod';

import { UIColorSchemeEnum } from '@job-agent/shared';

/**
 * Body of `PUT /api/ui-state/color-scheme`: the color scheme the owner chose
 */
export const uiStateColorSchemeBodySchema = z
  .object({ color_scheme: z.enum(UIColorSchemeEnum) })
  .transform(body => ({ colorScheme: body.color_scheme }));

/**
 * Parsed body of `PUT /api/ui-state/color-scheme`
 */
export type UIStateColorSchemeBodyType = z.output<typeof uiStateColorSchemeBodySchema>;
