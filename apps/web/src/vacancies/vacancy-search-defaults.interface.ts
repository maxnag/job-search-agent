import type { SeniorityLevelEnum, VacancyLastActionEnum, VacancyMatchVerdictEnum, VacancyStageEnum } from '@job-agent/shared';

/**
 * What a list of vacancies shows when its address names no filter — the list of `/vacancies` has its defaults, the
 * list of a company page has none
 */
export interface IVacancySearchDefaults {
  /**
   * Stages
   *
   * @var {readonly VacancyStageEnum[]}
   */
  readonly stage: readonly VacancyStageEnum[];

  /**
   * Verdicts
   *
   * @var {readonly VacancyMatchVerdictEnum[]}
   */
  readonly verdict: readonly VacancyMatchVerdictEnum[];

  /**
   * Country codes
   *
   * @var {readonly string[]}
   */
  readonly country: readonly string[];

  /**
   * Levels
   *
   * @var {readonly SeniorityLevelEnum[]}
   */
  readonly level: readonly SeniorityLevelEnum[];

  /**
   * The owner's latest choices
   *
   * @var {readonly VacancyLastActionEnum[]}
   */
  readonly lastAction: readonly VacancyLastActionEnum[];

  /**
   * First seen within this many days; undefined for any time
   *
   * @var {number | undefined}
   */
  readonly sinceDays: number | undefined;

  /**
   * The vacancies the owner opened show too
   *
   * @var {boolean}
   */
  readonly viewed: boolean;
}
