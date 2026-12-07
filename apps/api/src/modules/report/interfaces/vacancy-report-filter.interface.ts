import type { SeniorityLevelEnum, VacancyLastActionEnum, VacancyMatchVerdictEnum, VacancyStageEnum, WorkModeEnum } from '@job-agent/shared';

/**
 * Which positions the report shows: every condition given must hold, the values of one condition are alternatives
 */
export interface IVacancyReportFilter {
  /**
   * Positions of these sources
   *
   * @var {readonly number[]}
   */
  readonly sourceIds?: readonly number[];

  /**
   * At one of these stages
   *
   * @var {readonly VacancyStageEnum[]}
   */
  readonly stages?: readonly VacancyStageEnum[];

  /**
   * With one of these verdicts against the current resume of any profile
   *
   * @var {readonly VacancyMatchVerdictEnum[]}
   */
  readonly verdicts?: readonly VacancyMatchVerdictEnum[];

  /**
   * Text the skip reason or a finding of a verdict contains, case aside
   *
   * @var {string}
   */
  readonly reason?: string;

  /**
   * Country code
   *
   * @var {string}
   */
  readonly country?: string;

  /**
   * Work mode
   *
   * @var {WorkModeEnum}
   */
  readonly workMode?: WorkModeEnum;

  /**
   * Text the title contains, case aside
   *
   * @var {string}
   */
  readonly title?: string;

  /**
   * Text the company contains, case aside
   *
   * @var {string}
   */
  readonly company?: string;

  /**
   * Key of the company — its normalized name, matched exactly
   *
   * @var {string}
   */
  readonly companyKey?: string;

  /**
   * Country of the position is one of these ISO codes
   *
   * @var {readonly string[]}
   */
  readonly countries?: readonly string[];

  /**
   * At one of these seniority levels
   *
   * @var {readonly SeniorityLevelEnum[]}
   */
  readonly levels?: readonly SeniorityLevelEnum[];

  /**
   * City, case aside
   *
   * @var {string}
   */
  readonly city?: string;

  /**
   * Seniority level
   *
   * @var {SeniorityLevelEnum}
   */
  readonly level?: SeniorityLevelEnum;

  /**
   * The title or the company contains the text, case aside; a text of digits also finds the vacancy with that id
   *
   * @var {string}
   */
  readonly query?: string;

  /**
   * The latest choice of the owner about the position is one of these, `none` standing for no choice made yet
   *
   * @var {readonly VacancyLastActionEnum[]}
   */
  readonly lastActions?: readonly VacancyLastActionEnum[];

  /**
   * First seen within this many days
   *
   * @var {number}
   */
  readonly sinceDays?: number;

  /**
   * At most this many newest positions per source
   *
   * @var {number}
   */
  readonly limit?: number;

  /**
   * Show the closed positions too — they are hidden unless asked for, here or by their stage
   *
   * @var {boolean}
   */
  readonly closed?: boolean;

  /**
   * false — only the positions the owner has not opened; anything else — all of them. Read by the page of the list only
   *
   * @var {boolean}
   */
  readonly viewed?: boolean;
}
