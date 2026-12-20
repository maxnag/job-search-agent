import { connection } from 'next/server';
import 'server-only';
import { z } from 'zod';

import { OutOfFundsProviderEnum, OutOfFundsReasonEnum } from '@job-agent/shared';

import { APIClientError } from '../a-p-i-client.error';
import { APIHealthStatusEnum } from '../a-p-i-health-status.enum';
import type { IAPIHealth } from '../a-p-i-health.interface';
import { HEALTH_PARTS } from '../health-part.type';
import { serverLogger } from '../logger';
import { requestJSON } from './request';

/**
 * Status code of an answer the API gives when it runs but Postgres or Redis does not
 *
 * @type {number}
 */
const SERVICE_UNAVAILABLE = 503;

/**
 * The part of the `/health` answer the header needs
 */
const healthSchema = z
  .object({
    status: z.enum(['ok', 'error']),
    version: z.string(),
    uptime_seconds: z.number().int().nonnegative(),
    out_of_funds: z
      .array(z.object({ provider: z.enum(OutOfFundsProviderEnum), reason: z.enum(OutOfFundsReasonEnum), since: z.iso.datetime() }))
      .default([]),
    checks: z.object({ postgres: z.enum(['up', 'down']), redis: z.enum(['up', 'down']) })
  })
  .transform(({ uptime_seconds, out_of_funds, checks, ...health }) => ({
    ...health,
    uptimeSeconds: uptime_seconds,
    outOfFunds: out_of_funds.map(entry => ({ ...entry, since: new Date(entry.since) })),
    downParts: HEALTH_PARTS.filter(part => checks[part] === 'down')
  }));

/**
 * The health of the API
 */
export const healthAPI = {
  /**
   * State of the API — running, running without a dependency, or not reachable at all — with its version and uptime
   * when it answered. It is read on every request —
   * `connection()` tells Next the component is dynamic before the request is sent, so the catch below never hides that
   * signal from the build
   *
   * @returns {Promise<IAPIHealth>}
   */
  status: async (): Promise<IAPIHealth> => {
    await connection();

    try {
      const health = await requestJSON('/health', healthSchema, { acceptedStatuses: [SERVICE_UNAVAILABLE] });

      return {
        status: health.status === 'ok' ? APIHealthStatusEnum.OK : APIHealthStatusEnum.DEGRADED,
        version: health.version,
        uptimeSeconds: health.uptimeSeconds,
        outOfFunds: health.outOfFunds,
        downParts: health.downParts
      };
    } catch (error) {
      if (error instanceof APIClientError) {
        (await serverLogger('HealthAPI')).warn({ message: 'API health check failed', code: error.code });

        return { status: APIHealthStatusEnum.DOWN, outOfFunds: [], downParts: [] };
      }

      throw error;
    }
  }
};
