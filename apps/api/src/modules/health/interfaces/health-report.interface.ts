import type { IOutOfFundsEntry, LLMProviderEnum, LLMStepEnum } from '@job-agent/shared';

import type { HealthStateType } from './health-state.interface.js';

/**
 * What `GET /health` shows in production: no details of the dependencies leave the process
 */
export interface IHealthStatus {
  /**
   * `ok` when Postgres and Redis are up; the LLM never makes the application unhealthy
   *
   * @var {'ok' | 'error'}
   */
  readonly status: 'ok' | 'error';

  /**
   * Application version
   *
   * @var {string}
   */
  readonly version: string;

  /**
   * Whole seconds the process runs since its start
   *
   * @var {number}
   */
  readonly uptime_seconds: number;

  /**
   * Paid APIs out of funds — empty while every one has money or Redis does not answer
   *
   * @var {readonly IOutOfFundsEntry[]}
   */
  readonly out_of_funds: readonly IOutOfFundsEntry[];
}

/**
 * What `GET /health` shows in development and test: the state of every dependency
 */
export interface IHealthReport extends IHealthStatus {
  /**
   * State of every dependency
   *
   * @var {object}
   */
  readonly checks: {
    readonly postgres: HealthStateType;
    readonly redis: HealthStateType;
    readonly llm: HealthStateType;
  };

  /**
   * LLM provider, the configured models it lacks and the steps without settings
   *
   * @var {object}
   */
  readonly llm: {
    readonly provider: LLMProviderEnum;
    readonly missing_models: readonly string[];
    readonly missing_settings: readonly LLMStepEnum[];
  };
}
