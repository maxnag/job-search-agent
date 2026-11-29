import type { ApplicationChannelEnum } from '../applications/application-channel.enum.js';
import type { ApplicationStatusEnum } from '../applications/application-status.enum.js';
import type { IResumeContacts } from '../resumes/resume-contacts.interface.js';
import type { VacancyMatchVerdictEnum } from './vacancy-match-verdict.enum.js';

/**
 * A profile whose current resume fits the vacancy, with the contacts to apply with
 */
export interface IVacancyApplyProfile {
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
   * Verdict against its current resume — `fit` or `almost`
   *
   * @var {VacancyMatchVerdictEnum}
   */
  readonly verdict: VacancyMatchVerdictEnum;

  /**
   * Current resume version id
   *
   * @var {number}
   */
  readonly resumeId: number;

  /**
   * File name of the resume version
   *
   * @var {string}
   */
  readonly fileName: string;

  /**
   * Contacts of the version; null — it was read before contacts were kept
   *
   * @var {IResumeContacts | null}
   */
  readonly contacts: IResumeContacts | null;
}

/**
 * What the owner needs to apply: the page to apply on and the profiles that fit, best first
 */
export interface IVacancyApply {
  /**
   * Where to apply — the page of the position, or its copy on the board of the company when the page is never opened
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * The channel the application most likely goes through — chosen in the window of *Applied* until the owner changes it
   *
   * @var {ApplicationChannelEnum}
   */
  readonly channel: ApplicationChannelEnum;

  /**
   * Profiles that fit, best verdict first
   *
   * @var {readonly IVacancyApplyProfile[]}
   */
  readonly profiles: readonly IVacancyApplyProfile[];
}

/**
 * The application of the vacancy, in short
 */
export interface IVacancyCardApplication {
  /**
   * Application id
   *
   * @var {number}
   */
  readonly applicationId: number;

  /**
   * Current status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;

  /**
   * How it was sent; null — not told
   *
   * @var {ApplicationChannelEnum | null}
   */
  readonly channel: ApplicationChannelEnum | null;

  /**
   * When it was sent, ISO 8601
   *
   * @var {string}
   */
  readonly appliedAt: string;
}
