import { connection } from 'next/server';
import 'server-only';
import { z } from 'zod';

import { APIClientError } from '../a-p-i-client.error';
import { APIHealthStatusEnum } from '../a-p-i-health-status.enum';
import { requestJSON } from './request';

/**
 * Status code of an answer the API gives when it runs but a dependency (database, Redis, LLM) does not
 *
 * @type {number}
 */
const SERVICE_UNAVAILABLE = 503;

/**
 * The part of the `/health` answer the header needs
 */
const healthSchema = z.object({
  status: z.enum(['ok', 'error'])
});

/**
 * The health of the API
 */
export const healthAPI = {
  /**
   * State of the API: running, running without a dependency, or not reachable at all. It is read on every request —
   * `connection()` tells Next the component is dynamic before the request is sent, so the catch below never hides that
   * signal from the build
   *
   * @returns {Promise<APIHealthStatusEnum>}
   */
  status: async (): Promise<APIHealthStatusEnum> => {
    await connection();

    try {
      const health = await requestJSON('/health', healthSchema, { acceptedStatuses: [SERVICE_UNAVAILABLE] });

      return health.status === 'ok' ? APIHealthStatusEnum.OK : APIHealthStatusEnum.DEGRADED;
    } catch (error) {
      if (error instanceof APIClientError) {
        console.warn({ message: 'API health check failed', code: error.code });

        return APIHealthStatusEnum.DOWN;
      }

      throw error;
    }
  }
};
