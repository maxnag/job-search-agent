import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  type ISystemCharts,
  type ISystemMachine,
  LogServiceNameEnum,
  QUEUE_NAMES,
  type QueueNameEnum,
  type SystemChartPeriodEnum,
  SystemServiceStateEnum,
  resourceAttribute
} from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { PrometheusClient } from '../clients/prometheus.client.js';
import { chartMoments, chartRange } from '../helpers/chart-range.helper.js';
import type { PrometheusSeriesType } from '../schemas/prometheus-answer.schema.js';

/**
 * Milliseconds in a second — the unit of time in Prometheus
 *
 * @type {number}
 */
const SECOND_MS = 1000;

/**
 * Values of a series by moment
 */
type ValuesType = ReadonlyMap<number, number | null>;

/**
 * Values of every series by moment, the series named by one of its labels
 *
 * @param {readonly PrometheusSeriesType[]} series
 * @param {string} [label] None for an expression that gives one series
 *
 * @returns {ReadonlyMap<string, ValuesType>}
 */
function valuesBy(series: readonly PrometheusSeriesType[], label?: string): ReadonlyMap<string, ValuesType> {
  return new Map(
    series.map(({ labels, samples }) => [
      label === undefined ? '' : (labels[label] ?? ''),
      new Map(samples.map(sample => [sample.at, sample.value]))
    ])
  );
}

/**
 * Reads the charts and the Docker machine from Prometheus. The expressions are written here: a request names a period
 * only
 */
@Injectable()
export class SystemChartsService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(SystemChartsService.name);

  /**
   * Labels of the project — the containers are the same for every environment of it
   *
   * @var {string}
   */
  private readonly project: string;

  /**
   * Labels of the processes of this environment
   *
   * @var {string}
   */
  private readonly processes: string;

  /**
   * @param {PrometheusClient} prometheusClient
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    private readonly prometheusClient: PrometheusClient,
    configService: ConfigService<IEnv, true>
  ) {
    const attributes = configService.get('OTEL_RESOURCE_ATTRIBUTES', { infer: true });
    const label = (name: string, attribute: string): string => `${name}=${JSON.stringify(resourceAttribute(attributes, attribute) ?? '')}`;

    this.project = label('service_namespace', 'service.namespace');
    this.processes = `${this.project},${label('deployment_environment_name', 'deployment.environment.name')}`;
  }

  /**
   * The charts of a period; without Prometheus they are empty and say why
   *
   * @param {SystemChartPeriodEnum} period
   *
   * @returns {Promise<ISystemCharts>}
   */
  async find(period: SystemChartPeriodEnum): Promise<ISystemCharts> {
    if (!this.prometheusClient.isConfigured) {
      return { state: SystemServiceStateEnum.OFF, points: [] };
    }

    try {
      return { state: SystemServiceStateEnum.UP, points: await this.points(period) };
    } catch (error) {
      this.logger.warn({ message: 'Charts not read', err: error });

      return { state: SystemServiceStateEnum.DOWN, points: [] };
    }
  }

  /**
   * Memory and disk of the Docker machine now; null when Prometheus does not answer or knows nothing of it
   *
   * @returns {Promise<{ state: SystemServiceStateEnum, docker: ISystemMachine | null }>}
   */
  async findDocker(): Promise<{ readonly state: SystemServiceStateEnum; readonly docker: ISystemMachine | null }> {
    if (!this.prometheusClient.isConfigured) {
      return { state: SystemServiceStateEnum.OFF, docker: null };
    }

    try {
      const names = 'system_memory_limit_bytes|system_linux_memory_available_bytes|system_filesystem_usage_bytes';
      const series = await this.prometheusClient.query(
        `max by (__name__, state) ({__name__=~"${names}",service_name="docker",${this.project}})`
      );
      const read = (name: string, state?: string): number | undefined =>
        series.find(({ labels }) => labels.__name__ === name && labels.state === state)?.samples[0]?.value ?? undefined;
      const limit = read('system_memory_limit_bytes');
      const available = read('system_linux_memory_available_bytes');
      const used = read('system_filesystem_usage_bytes', 'used');
      const free = read('system_filesystem_usage_bytes', 'free');
      const docker: ISystemMachine = {
        memory: limit === undefined || available === undefined ? null : { used_bytes: limit - available, total_bytes: limit },
        disk: used === undefined || free === undefined ? null : { used_bytes: used, total_bytes: used + free }
      };

      return { state: SystemServiceStateEnum.UP, docker: docker.memory === null && docker.disk === null ? null : docker };
    } catch (error) {
      this.logger.warn({ message: 'Docker machine not read', err: error });

      return { state: SystemServiceStateEnum.DOWN, docker: null };
    }
  }

  /**
   * Every moment of a period with its values, null where nothing was measured
   *
   * @param {SystemChartPeriodEnum} period
   *
   * @throws {Error} From `PrometheusClient`
   *
   * @returns {Promise<ISystemCharts['points']>}
   */
  private async points(period: SystemChartPeriodEnum): Promise<ISystemCharts['points']> {
    const range = chartRange(period, new Date());
    const ask = async (query: string): Promise<PrometheusSeriesType[]> => this.prometheusClient.queryRange(query, range);
    const ready = `job_agent_queue_jobs{${this.processes},state=~"waiting|prioritized"}`;
    const mac = `${this.processes},service_name=${JSON.stringify(LogServiceNameEnum.API)}`;
    const memory = `system_memory_usage_bytes{${mac}}`;
    const [cpu, macMemory, dockerMemory, processMemory, queues] = await Promise.all([
      ask(`1 - avg(system_cpu_utilization{${mac},cpu_mode="idle"})`),
      ask(`sum(${memory.replace('}', ',system_memory_state="used"}')}) / sum(${memory})`),
      ask(
        `1 - max(system_linux_memory_available_bytes{service_name="docker",${this.project}}) / max(system_memory_limit_bytes{service_name="docker",${this.project}})`
      ),
      ask(`max by (service_name) (process_memory_usage{${this.processes}})`),
      ask(`sum by (queue) (${ready})`)
    ]);
    const one = (series: PrometheusSeriesType[]): ValuesType | undefined => valuesBy(series).get('');
    const processes = valuesBy(processMemory, 'service_name');
    const queueValues = valuesBy(queues, 'queue');

    return chartMoments(range).map(moment => ({
      at: new Date(moment * SECOND_MS).toISOString(),
      mac_cpu: one(cpu)?.get(moment) ?? null,
      mac_memory: one(macMemory)?.get(moment) ?? null,
      docker_memory: one(dockerMemory)?.get(moment) ?? null,
      api_memory: processes.get(LogServiceNameEnum.API)?.get(moment) ?? null,
      web_memory: processes.get(LogServiceNameEnum.WEB)?.get(moment) ?? null,
      queues: Object.fromEntries(QUEUE_NAMES.map(name => [name, queueValues.get(name)?.get(moment) ?? null])) as Record<
        QueueNameEnum,
        number | null
      >
    }));
  }
}
