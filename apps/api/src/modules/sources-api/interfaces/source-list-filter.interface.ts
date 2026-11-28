import type { SourceFetchModeEnum, SourceStatusEnum } from '@job-agent/shared';

/**
 * Which sources to list: every condition given must hold
 */
export interface ISourceListFilter {
  /**
   * With this status set by the crawler
   *
   * @var {SourceStatusEnum}
   */
  readonly status?: SourceStatusEnum;

  /**
   * Loaded this way
   *
   * @var {SourceFetchModeEnum}
   */
  readonly fetchMode?: SourceFetchModeEnum;

  /**
   * Switched on, or off, by the owner
   *
   * @var {boolean}
   */
  readonly active?: boolean;

  /**
   * Only the vacancies in one of these countries count as open, fit or almost
   *
   * @var {readonly string[]}
   */
  readonly countries?: readonly string[];
}
