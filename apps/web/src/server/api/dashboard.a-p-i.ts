import { connection } from 'next/server';
import 'server-only';

import { appendAll } from '@/search/query-writer.helper';

import { type DashboardType, dashboardSchema } from '../schemas/dashboard.schema';
import { requestJSON } from './request';

/**
 * The home page of the API — `/api/dashboard`
 */
export const dashboardAPI = {
  /**
   * The summary of the last days, today counted; the vacancies only of the countries
   *
   * @param {number} days
   * @param {readonly string[]} countries
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<DashboardType>}
   */
  get: async (days: number, countries: readonly string[]): Promise<DashboardType> => {
    await connection();

    const query = new URLSearchParams({ days: String(days) });

    appendAll(query, 'country', countries);

    return requestJSON(`/api/dashboard?${query.toString()}`, dashboardSchema);
  }
};
