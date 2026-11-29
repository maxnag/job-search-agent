import type { RoleFamilyEnum, SeniorityLevelEnum, WorkModeEnum } from '@job-agent/shared';

/**
 * A vacancy of a source the LLM has read at the listing step — what a scan takes from the database instead of asking
 * again
 */
export interface IListedVacancy {
  /**
   * URL of the vacancy page
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * Title
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * Company
   *
   * @var {string}
   */
  readonly company: string;

  /**
   * ISO 3166-1 alpha-2 code of the country
   *
   * @var {string | null}
   */
  readonly country: string | null;

  /**
   * City in English
   *
   * @var {string | null}
   */
  readonly city: string | null;

  /**
   * Work mode
   *
   * @var {WorkModeEnum | null}
   */
  readonly workMode: WorkModeEnum | null;

  /**
   * Family of the role
   *
   * @var {RoleFamilyEnum | null}
   */
  readonly roleFamily: RoleFamilyEnum | null;

  /**
   * Level
   *
   * @var {SeniorityLevelEnum | null}
   */
  readonly level: SeniorityLevelEnum | null;

  /**
   * When the LLM last read it at the listing step
   *
   * @var {Date}
   */
  readonly listingReadAt: Date;
}
