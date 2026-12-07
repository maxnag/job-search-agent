import type { ApplicationStatusEnum, VacancyActionKindEnum } from '@job-agent/shared';

/**
 * The application of the owner to a vacancy, as a message names it
 */
export interface IVacancyApplicationNotice {
  /**
   * When the owner applied
   *
   * @var {Date}
   */
  readonly appliedAt: Date;

  /**
   * Its status now
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;
}

/**
 * What the owner already did about a vacancy — every message about it takes it into account
 */
export interface IVacancyPrevious {
  /**
   * The latest choice; none — never chosen
   *
   * @var {VacancyActionKindEnum | undefined}
   */
  readonly choice: VacancyActionKindEnum | undefined;

  /**
   * The application; none — never applied
   *
   * @var {IVacancyApplicationNotice | undefined}
   */
  readonly application: IVacancyApplicationNotice | undefined;
}
