'use server';

import { z } from 'zod';

import { UIColorSchemeEnum, UIDeviceEnum, UIFilterPanelEnum, UIStatePageEnum } from '@job-agent/shared';

import { onAPIError } from '@/server/api-fallback.helper';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';

/**
 * Server Action: remember the query of a list, before the list is opened with it
 *
 * @param {UIStatePageEnum} page
 * @param {string} query Without `?`; empty for the defaults
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<void>}
 */
export async function rememberSearchAction(page: UIStatePageEnum, query: string): Promise<void> {
  const request = z.object({ page: z.enum(UIStatePageEnum), query: z.string() }).safeParse({ page, query });

  if (request.success) {
    await onAPIError(
      { message: 'UI state not remembered', what: 'search' },
      () => undefined,
      async () => uiStateAPI.rememberSearch(request.data)
    );
  }
}

/**
 * Server Action: remember the color scheme
 *
 * @param {UIColorSchemeEnum} colorScheme
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<void>}
 */
export async function rememberColorSchemeAction(colorScheme: UIColorSchemeEnum): Promise<void> {
  const scheme = z.enum(UIColorSchemeEnum).safeParse(colorScheme);

  if (scheme.success) {
    await onAPIError(
      { message: 'UI state not remembered', what: 'color_scheme' },
      () => undefined,
      async () => uiStateAPI.rememberColorScheme({ color_scheme: scheme.data })
    );
  }
}

/**
 * Server Action: remember whether a filter panel is open on a kind of screen
 *
 * @param {UIFilterPanelEnum} panel
 * @param {UIDeviceEnum} device
 * @param {boolean} opened
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<void>}
 */
export async function rememberFiltersOpenAction(panel: UIFilterPanelEnum, device: UIDeviceEnum, opened: boolean): Promise<void> {
  const request = z
    .object({ panel: z.enum(UIFilterPanelEnum), device: z.enum(UIDeviceEnum), opened: z.boolean() })
    .safeParse({ panel, device, opened });

  if (request.success) {
    await onAPIError(
      { message: 'UI state not remembered', what: 'filters_open' },
      () => undefined,
      async () => uiStateAPI.rememberFiltersOpen(request.data)
    );
  }
}
