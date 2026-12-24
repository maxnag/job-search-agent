import type { LLMProviderEnum } from '../llm/l-l-m-provider.enum.js';
import type { LLMStepEnum } from '../llm/l-l-m-step.enum.js';
import type { QueueNameEnum } from '../queues/queue-name.enum.js';
import type { SystemServiceStateEnum } from './system-service-state.enum.js';
import type { SystemServiceEnum } from './system-service.enum.js';

/**
 * One service with its state
 */
export interface ISystemService {
  /**
   * Service
   *
   * @var {SystemServiceEnum}
   */
  readonly service: SystemServiceEnum;

  /**
   * State now
   *
   * @var {SystemServiceStateEnum}
   */
  readonly state: SystemServiceStateEnum;
}

/**
 * A model the steps of the LLM run on
 */
export interface ISystemLLMModel {
  /**
   * Model
   *
   * @var {string}
   */
  readonly model: string;

  /**
   * Steps that run on it
   *
   * @var {LLMStepEnum[]}
   */
  readonly steps: LLMStepEnum[];

  /**
   * The provider answers and has no such model
   *
   * @var {boolean}
   */
  readonly is_missing: boolean;
}

/**
 * The jobs of one queue now
 */
export interface ISystemQueue {
  /**
   * Queue
   *
   * @var {QueueNameEnum}
   */
  readonly queue: QueueNameEnum;

  /**
   * Jobs ready to run that no worker has taken
   *
   * @var {number}
   */
  readonly ready: number;

  /**
   * Jobs being run
   *
   * @var {number}
   */
  readonly active: number;

  /**
   * Jobs that wait for their time: retries and the next run of a schedule
   *
   * @var {number}
   */
  readonly delayed: number;

  /**
   * Jobs given up that are still kept
   *
   * @var {number}
   */
  readonly failed: number;

  /**
   * How long the oldest ready job has waited, zero when none waits
   *
   * @var {number}
   */
  readonly oldest_ready_ms: number;
}

/**
 * The calls of the LLM added up
 */
export interface ISystemLLMTotals {
  /**
   * Price of the calls in USD, those without a price left out
   *
   * @var {number}
   */
  readonly cost_usd: number;

  /**
   * Calls
   *
   * @var {number}
   */
  readonly calls: number;

  /**
   * Calls without a usable answer
   *
   * @var {number}
   */
  readonly failed_calls: number;

  /**
   * Calls whose answer was paid for, but whose model has no price in `llm_prices`
   *
   * @var {number}
   */
  readonly unpriced_calls: number;

  /**
   * Tokens of the requests, those of the cache included
   *
   * @var {number}
   */
  readonly input_tokens: number;

  /**
   * Tokens of the answers
   *
   * @var {number}
   */
  readonly output_tokens: number;
}

/**
 * The calls of one local day
 */
export interface ISystemLLMDay {
  /**
   * Local day, `YYYY-MM-DD`
   *
   * @var {string}
   */
  readonly day: string;

  /**
   * Price of its calls in USD
   *
   * @var {number}
   */
  readonly cost_usd: number;
}

/**
 * The calls of one step by one model
 */
export interface ISystemLLMStep extends ISystemLLMTotals {
  /**
   * Pipeline step
   *
   * @var {LLMStepEnum}
   */
  readonly step: LLMStepEnum;

  /**
   * Model
   *
   * @var {string}
   */
  readonly model: string;
}

/**
 * The spend on the LLM by the local days: today, the last 7 and the last 30 days, today counted
 */
export interface ISystemLLMSpend {
  /**
   * Today
   *
   * @var {ISystemLLMTotals}
   */
  readonly today: ISystemLLMTotals;

  /**
   * The last 7 days
   *
   * @var {ISystemLLMTotals}
   */
  readonly week: ISystemLLMTotals;

  /**
   * The last 30 days
   *
   * @var {ISystemLLMTotals}
   */
  readonly month: ISystemLLMTotals;

  /**
   * Each of the last 30 days, the empty ones too
   *
   * @var {ISystemLLMDay[]}
   */
  readonly days: ISystemLLMDay[];

  /**
   * Steps and models of the last 30 days, the dearest first
   *
   * @var {ISystemLLMStep[]}
   */
  readonly steps: ISystemLLMStep[];
}

/**
 * One statement of Postgres by its statistics
 */
export interface ISystemSlowQuery {
  /**
   * Text with `$1` in place of every value
   *
   * @var {string}
   */
  readonly query: string;

  /**
   * How many times it ran
   *
   * @var {number}
   */
  readonly calls: number;

  /**
   * Average duration
   *
   * @var {number}
   */
  readonly mean_ms: number;

  /**
   * Longest duration
   *
   * @var {number}
   */
  readonly max_ms: number;

  /**
   * Duration of all its runs together
   *
   * @var {number}
   */
  readonly total_ms: number;
}

/**
 * The statements slower than `SLOW_QUERY_MEAN_MS` on average
 */
export interface ISystemSlowQueries {
  /**
   * Since when they are counted, ISO 8601
   *
   * @var {string}
   */
  readonly since: string;

  /**
   * Statements, the slowest first; empty when none is slow
   *
   * @var {ISystemSlowQuery[]}
   */
  readonly queries: ISystemSlowQuery[];
}

/**
 * How much of a resource is taken
 */
export interface ISystemUsage {
  /**
   * Taken, in bytes
   *
   * @var {number}
   */
  readonly used_bytes: number;

  /**
   * All of it, in bytes
   *
   * @var {number}
   */
  readonly total_bytes: number;
}

/**
 * Memory and disk of a machine; null for one that could not be read
 */
export interface ISystemMachine {
  /**
   * Memory
   *
   * @var {ISystemUsage | null}
   */
  readonly memory: ISystemUsage | null;

  /**
   * Disk
   *
   * @var {ISystemUsage | null}
   */
  readonly disk: ISystemUsage | null;
}

/**
 * The state of the agent now. A part that could not be read is null: one broken dependency never hides the others
 */
export interface ISystem {
  /**
   * Version of the API
   *
   * @var {string}
   */
  readonly version: string;

  /**
   * Whole seconds the API runs since its start
   *
   * @var {number}
   */
  readonly uptime_seconds: number;

  /**
   * Provider of the LLM in use
   *
   * @var {LLMProviderEnum}
   */
  readonly llm_provider: LLMProviderEnum;

  /**
   * Models of the provider in use, from `llm_settings`; null while Postgres does not answer
   *
   * @var {ISystemLLMModel[] | null}
   */
  readonly llm_models: ISystemLLMModel[] | null;

  /**
   * Every service with its state
   *
   * @var {ISystemService[]}
   */
  readonly services: ISystemService[];

  /**
   * Every queue; null while Redis does not answer
   *
   * @var {ISystemQueue[] | null}
   */
  readonly queues: ISystemQueue[] | null;

  /**
   * Spend on the LLM; null while Postgres does not answer
   *
   * @var {ISystemLLMSpend | null}
   */
  readonly llm_spend: ISystemLLMSpend | null;

  /**
   * The slowest queries; null while Postgres does not answer or keeps no statistics
   *
   * @var {ISystemSlowQueries | null}
   */
  readonly slow_queries: ISystemSlowQueries | null;

  /**
   * The machine the API, the web UI and the files of the databases are on
   *
   * @var {ISystemMachine}
   */
  readonly mac: ISystemMachine;

  /**
   * The Linux machine of Docker Desktop with its limits; null without Prometheus
   *
   * @var {ISystemMachine | null}
   */
  readonly docker: ISystemMachine | null;
}

/**
 * One moment of the charts; null where nothing was measured
 */
export interface ISystemChartPoint {
  /**
   * Moment, ISO 8601
   *
   * @var {string}
   */
  readonly at: string;

  /**
   * Taken share of the cores of the Mac, from 0 to 1
   *
   * @var {number | null}
   */
  readonly mac_cpu: number | null;

  /**
   * Taken share of the memory of the Mac, from 0 to 1
   *
   * @var {number | null}
   */
  readonly mac_memory: number | null;

  /**
   * Taken share of the memory of the Docker machine, from 0 to 1
   *
   * @var {number | null}
   */
  readonly docker_memory: number | null;

  /**
   * Memory of the API in bytes
   *
   * @var {number | null}
   */
  readonly api_memory: number | null;

  /**
   * Memory of the web server in bytes
   *
   * @var {number | null}
   */
  readonly web_memory: number | null;

  /**
   * Ready jobs of every queue
   *
   * @var {Record<QueueNameEnum, number | null>}
   */
  readonly queues: Readonly<Record<QueueNameEnum, number | null>>;
}

/**
 * The charts of a period
 */
export interface ISystemCharts {
  /**
   * State of Prometheus; the points are empty unless it is up
   *
   * @var {SystemServiceStateEnum}
   */
  readonly state: SystemServiceStateEnum;

  /**
   * Evenly spaced moments, the latest last
   *
   * @var {ISystemChartPoint[]}
   */
  readonly points: ISystemChartPoint[];
}
