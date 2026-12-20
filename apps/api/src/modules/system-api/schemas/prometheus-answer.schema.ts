import { z } from 'zod';

/**
 * A value of Prometheus: the time in seconds and the number as text; `NaN` and the infinities, which mean nothing was
 * measured, become null
 */
const sampleSchema = z.tuple([z.number(), z.string()]).transform(([at, text]) => {
  const value = +text;

  return { at, value: Number.isFinite(value) ? value : null };
});

/**
 * Answer of `/api/v1/query` with a vector and of `/api/v1/query_range` with a matrix: a series has one value or many
 */
export const prometheusAnswerSchema = z.object({
  status: z.literal('success'),
  data: z.object({
    result: z.array(
      z
        .object({ metric: z.record(z.string(), z.string()), value: sampleSchema.optional(), values: z.array(sampleSchema).optional() })
        .transform(({ metric, value, values = [] }) => ({ labels: metric, samples: value === undefined ? values : [value] }))
    )
  })
});

/**
 * The series of an answer of Prometheus
 */
export type PrometheusSeriesType = z.output<typeof prometheusAnswerSchema>['data']['result'][number];
