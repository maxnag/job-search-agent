import 'server-only';

import type { IViewedRequest } from '@job-agent/shared';

import { APIClientError } from '../a-p-i-client.error';
import { APIErrorCodeEnum } from '../a-p-i-error-code.enum';
import { requestRaw } from './request';

/**
 * The marks *opened* of the API — `/api/viewed`
 */
export const viewedAPI = {
  /**
   * Mark a record as opened
   *
   * @param {IViewedRequest} record
   *
   * @throws {APIClientError} `API_UNAVAILABLE`, `API_TIMEOUT` or `API_ERROR`
   *
   * @returns {Promise<void>}
   */
  mark: async (record: IViewedRequest): Promise<void> => {
    const path = '/api/viewed';
    const response = await requestRaw(path, { method: 'POST', body: record });

    if (!response.ok) {
      throw new APIClientError(APIErrorCodeEnum.API_ERROR, `The API answered ${path} with ${response.status}`);
    }
  }
};
