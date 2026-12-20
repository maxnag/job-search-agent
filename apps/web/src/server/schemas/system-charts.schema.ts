import { z } from 'zod';

import { type ISystemCharts, QueueNameEnum, SystemServiceStateEnum } from '@job-agent/shared';

/**
 * Answer of `GET /api/system/charts`
 */
export const systemChartsSchema = z.object({
  state: z.enum(SystemServiceStateEnum),
  points: z.array(
    z
      .object({
        at: z.iso.datetime(),
        mac_cpu: z.number().nullable(),
        mac_memory: z.number().nullable(),
        docker_memory: z.number().nullable(),
        api_memory: z.number().nullable(),
        web_memory: z.number().nullable(),
        queues: z.record(z.enum(QueueNameEnum), z.number().nullable())
      })
      .transform(point => ({
        at: point.at,
        macCPU: point.mac_cpu,
        macMemory: point.mac_memory,
        dockerMemory: point.docker_memory,
        apiMemory: point.api_memory,
        webMemory: point.web_memory,
        queues: point.queues
      }))
  )
}) satisfies z.ZodType<unknown, ISystemCharts>;

/**
 * Validated answer of `GET /api/system/charts`
 */
export type SystemChartsType = z.infer<typeof systemChartsSchema>;
