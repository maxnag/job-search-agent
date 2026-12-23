import { connection } from 'next/server';
import { cache } from 'react';
import 'server-only';
import { z } from 'zod';

import {
  type IUIState,
  type IUIStateColorSchemeRequest,
  type IUIStateFiltersOpenRequest,
  type IUIStateSearchRequest,
  UIColorSchemeEnum,
  UIDeviceEnum,
  UIFilterPanelEnum,
  UIStatePageEnum
} from '@job-agent/shared';

import { APIClientError } from '../a-p-i-client.error';
import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { serverLogger } from '../logger';
import { requestJSON, requestRaw } from './request';

/**
 * What the web shows when nothing was remembered or the API does not answer
 *
 * @type {IUIState}
 */
const NOTHING_REMEMBERED: IUIState = { color_scheme: UIColorSchemeEnum.AUTO, filters_open: {}, searches: {} };

/**
 * Answer of `GET /api/ui-state`
 */
const uiStateSchema = z.object({
  color_scheme: z.enum(UIColorSchemeEnum),
  filters_open: z.partialRecord(z.enum(UIFilterPanelEnum), z.partialRecord(z.enum(UIDeviceEnum), z.boolean())),
  searches: z.partialRecord(z.enum(UIStatePageEnum), z.string())
});

/**
 * Send one remembered choice; a refusal is an error of the API
 *
 * @param {string} path
 * @param {unknown} body
 *
 * @throws {APIClientError} If the API is not reachable or refuses
 *
 * @returns {Promise<void>}
 */
async function put(path: string, body: unknown): Promise<void> {
  const response = await requestRaw(path, { method: 'PUT', body });

  if (!response.ok) {
    throw new APIClientError(APIErrorCodeEnum.API_ERROR, `The API answered ${path} with ${response.status}`);
  }
}

/**
 * The owner's choices the web remembers: the query of each list, the color scheme, each filter panel per kind of screen
 */
export const uiStateAPI = {
  /**
   * Everything remembered, read once per request of a page — the layout and the page share it; nothing remembered
   * when the API does not answer
   *
   * @throws {Error} If something other than the API fails
   *
   * @returns {Promise<IUIState>}
   */
  find: cache(async (): Promise<IUIState> => {
    await connection();

    try {
      return await requestJSON('/api/ui-state', uiStateSchema);
    } catch (error) {
      if (error instanceof APIClientError) {
        (await serverLogger('UIStateAPI')).warn({ message: 'UI state not read', code: error.code });

        return NOTHING_REMEMBERED;
      }

      throw error;
    }
  }),

  /**
   * Remember the query of a list
   *
   * @param {IUIStateSearchRequest} request
   *
   * @throws {APIClientError} If the API is not reachable or refuses
   *
   * @returns {Promise<void>}
   */
  rememberSearch: async (request: IUIStateSearchRequest): Promise<void> => put('/api/ui-state/search', request),

  /**
   * Remember the color scheme
   *
   * @param {IUIStateColorSchemeRequest} request
   *
   * @throws {APIClientError} If the API is not reachable or refuses
   *
   * @returns {Promise<void>}
   */
  rememberColorScheme: async (request: IUIStateColorSchemeRequest): Promise<void> => put('/api/ui-state/color-scheme', request),

  /**
   * Remember whether a filter panel is open on a kind of screen
   *
   * @param {IUIStateFiltersOpenRequest} request
   *
   * @throws {APIClientError} If the API is not reachable or refuses
   *
   * @returns {Promise<void>}
   */
  rememberFiltersOpen: async (request: IUIStateFiltersOpenRequest): Promise<void> => put('/api/ui-state/filters-open', request)
};
