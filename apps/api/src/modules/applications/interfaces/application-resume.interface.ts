import type { VacancyMatchVerdictEnum } from '@job-agent/shared';

/**
 * The current resume of a profile that fits a vacancy
 */
export interface IFittingResume {
  /**
   * Profile id
   *
   * @var {number}
   */
  readonly profileId: number;

  /**
   * Profile
   *
   * @var {string}
   */
  readonly profile: string;

  /**
   * Verdict — `fit` or `almost`
   *
   * @var {VacancyMatchVerdictEnum}
   */
  readonly verdict: VacancyMatchVerdictEnum;

  /**
   * Resume version id
   *
   * @var {number}
   */
  readonly resumeId: number;

  /**
   * File name
   *
   * @var {string}
   */
  readonly fileName: string;

  /**
   * What the extraction of the version stored
   *
   * @var {Record<string, unknown>}
   */
  readonly data: Record<string, unknown>;
}

/**
 * The resume version an application went with, as the repository reads it
 */
export interface IApplicationResumeRow {
  /**
   * Resume version id
   *
   * @var {number}
   */
  readonly resumeId: number;

  /**
   * Profile
   *
   * @var {string}
   */
  readonly profile: string;

  /**
   * File name
   *
   * @var {string}
   */
  readonly fileName: string;
}
