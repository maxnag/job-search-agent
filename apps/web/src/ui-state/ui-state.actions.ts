'use server';

import { z } from 'zod';

import { UIColorSchemeEnum, UIDeviceEnum, UIStatePageEnum } from '@job-agent/shared';

import { APIClientError } from '@/server/a-p-i-client.error';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';

/**
 * Send a choice to the API; a failure of the API only leaves it unremembered
 *
 * @param {string} what What is remembered, for the warning
 * @param {() => Promise<void>} send
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<void>}
 */
async function remember(what: string, send: () => Promise<void>): Promise<void> {
  try {
    await send();
  } catch (error) {
    if (error instanceof APIClientError) {
      console.warn({ message: 'UI state not remembered', what, code: error.code });

      return;
    }

    throw error;
  }
}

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
    await remember('search', async () => uiStateAPI.rememberSearch(request.data));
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
    await remember('color_scheme', async () => uiStateAPI.rememberColorScheme({ color_scheme: scheme.data }));
  }
}

/**
 * Server Action: remember whether the filter panel is open on a kind of screen
 *
 * @param {UIDeviceEnum} device
 * @param {boolean} opened
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<void>}
 */
export async function rememberFiltersOpenAction(device: UIDeviceEnum, opened: boolean): Promise<void> {
  const request = z.object({ device: z.enum(UIDeviceEnum), opened: z.boolean() }).safeParse({ device, opened });

  if (request.success) {
    await remember('filters_open', async () => uiStateAPI.rememberFiltersOpen(request.data));
  }
}
