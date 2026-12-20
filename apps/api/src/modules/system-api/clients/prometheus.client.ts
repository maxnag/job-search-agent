import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { IEnv } from '../../../config/env.schema.js';
import type { IChartRange } from '../interfaces/chart-range.interface.js';
import { type PrometheusSeriesType, prometheusAnswerSchema } from '../schemas/prometheus-answer.schema.js';

/**
 * Asks Prometheus — the server the API sends its metrics to: its address is the one of the sending without the path
 */
@Injectable()
export class PrometheusClient {
  /**
   * Origin of Prometheus; undefined when the metrics are switched off
   *
   * @var {string | undefined}
   */
  private readonly origin?: string;

  /**
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(private readonly configService: ConfigService<IEnv, true>) {
    const endpoint = this.configService.get('OTEL_EXPORTER_OTLP_METRICS_ENDPOINT', { infer: true });

    this.origin = endpoint === undefined ? undefined : new URL(endpoint).origin;
  }

  /**
   * Whether there is a Prometheus to ask
   *
   * @returns {boolean}
   */
  get isConfigured(): boolean {
    return this.origin !== undefined;
  }

  /**
   * Values of an expression now
   *
   * @param {string} query PromQL, written in the code — never taken from a request
   *
   * @throws {Error} `PROMETHEUS_UNAVAILABLE` or `PROMETHEUS_INVALID_ANSWER`
   *
   * @returns {Promise<PrometheusSeriesType[]>}
   */
  async query(query: string): Promise<PrometheusSeriesType[]> {
    return this.ask('/api/v1/query', { query });
  }

  /**
   * Values of an expression at every moment of a range
   *
   * @param {string} query PromQL, written in the code — never taken from a request
   * @param {IChartRange} range
   *
   * @throws {Error} `PROMETHEUS_UNAVAILABLE` or `PROMETHEUS_INVALID_ANSWER`
   *
   * @returns {Promise<PrometheusSeriesType[]>}
   */
  async queryRange(query: string, range: IChartRange): Promise<PrometheusSeriesType[]> {
    return this.ask('/api/v1/query_range', {
      query,
      start: String(range.start),
      end: String(range.end),
      step: String(range.step)
    });
  }

  /**
   * Send a request and check the answer
   *
   * @param {string} path
   * @param {Record<string, string>} parameters
   *
   * @throws {Error} `PROMETHEUS_UNAVAILABLE` or `PROMETHEUS_INVALID_ANSWER`
   *
   * @returns {Promise<PrometheusSeriesType[]>}
   */
  private async ask(path: string, parameters: Record<string, string>): Promise<PrometheusSeriesType[]> {
    if (this.origin === undefined) {
      throw new Error('PROMETHEUS_UNAVAILABLE: OTEL_EXPORTER_OTLP_METRICS_ENDPOINT is not set');
    }

    let body: unknown;

    try {
      const response = await fetch(`${this.origin}${path}?${new URLSearchParams(parameters).toString()}`, {
        signal: AbortSignal.timeout(this.configService.get('PROMETHEUS_TIMEOUT_MS', { infer: true }))
      });

      body = await response.json();
    } catch (error) {
      throw new Error('PROMETHEUS_UNAVAILABLE: no answer', { cause: error });
    }

    const answer = prometheusAnswerSchema.safeParse(body);

    if (!answer.success) {
      throw new Error('PROMETHEUS_INVALID_ANSWER: an error or an unknown shape', { cause: answer.error });
    }

    return answer.data.data.result;
  }
}
