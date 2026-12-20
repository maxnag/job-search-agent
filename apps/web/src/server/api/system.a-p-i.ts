import { connection } from 'next/server';
import 'server-only';

import type { SystemChartPeriodEnum } from '@job-agent/shared';

import { APIClientError } from '../a-p-i-client.error';
import { serverLogger } from '../logger';
import { type SystemChartsType, systemChartsSchema } from '../schemas/system-charts.schema';
import { type SystemType, systemSchema } from '../schemas/system.schema';
import { requestJSON } from './request';

/**
 * Give the answer, or nothing when the API fails: the page about the system says so itself instead of breaking
 *
 * @param {string} message
 * @param {() => Promise<TAnswer>} send
 *
 * @template TAnswer
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<TAnswer | undefined>}
 */
async function orNothing<TAnswer>(message: string, send: () => Promise<TAnswer>): Promise<TAnswer | undefined> {
  try {
    return await send();
  } catch (error) {
    if (error instanceof APIClientError) {
      (await serverLogger('SystemAPI')).warn({ message, code: error.code });

      return undefined;
    }

    throw error;
  }
}

/**
 * The page "System" of the API — `/api/system`
 */
export const systemAPI = {
  /**
   * The state of the agent now; undefined when the API fails
   *
   * @throws {Error} If something other than the API fails
   *
   * @returns {Promise<SystemType | undefined>}
   */
  get: async (): Promise<SystemType | undefined> => {
    await connection();

    return orNothing('State of the system not read', async () => requestJSON('/api/system', systemSchema));
  },

  /**
   * The charts of a period; undefined when the API fails
   *
   * @param {SystemChartPeriodEnum} period
   *
   * @throws {Error} If something other than the API fails
   *
   * @returns {Promise<SystemChartsType | undefined>}
   */
  charts: async (period: SystemChartPeriodEnum): Promise<SystemChartsType | undefined> => {
    await connection();

    return orNothing('Charts of the system not read', async () =>
      requestJSON(`/api/system/charts?${new URLSearchParams({ period }).toString()}`, systemChartsSchema)
    );
  }
};
