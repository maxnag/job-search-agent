import type { WorkModeEnum } from '@job-agent/shared';

import type { IVacancyData, IVacancySkill } from './vacancy-data.interface.js';

/**
 * A skill of a vacancy as `vacancies.vacancy_data` stores it
 */
export interface IStoredVacancySkill extends Omit<IVacancySkill, 'isUnknown'> {
  /**
   * True when the dictionary does not know the skill
   *
   * @var {boolean}
   */
  readonly is_unknown: boolean;
}

/**
 * `vacancies.vacancy_data`: the normalized extraction under the names of the database
 */
export interface IStoredVacancyData extends Omit<
  IVacancyData,
  'workMode' | 'requiredLanguages' | 'preferredLanguages' | 'frameworks' | 'yearsRequired'
> {
  /**
   * Work mode
   *
   * @var {WorkModeEnum | null}
   */
  readonly work_mode: WorkModeEnum | null;

  /**
   * Programming languages the vacancy requires
   *
   * @var {readonly IStoredVacancySkill[]}
   */
  readonly required_languages: readonly IStoredVacancySkill[];

  /**
   * Programming languages the vacancy names as an advantage
   *
   * @var {readonly IStoredVacancySkill[]}
   */
  readonly preferred_languages: readonly IStoredVacancySkill[];

  /**
   * Frameworks and tools
   *
   * @var {readonly IStoredVacancySkill[]}
   */
  readonly frameworks: readonly IStoredVacancySkill[];

  /**
   * Years of experience required
   *
   * @var {number | null}
   */
  readonly years_required: number | null;
}
