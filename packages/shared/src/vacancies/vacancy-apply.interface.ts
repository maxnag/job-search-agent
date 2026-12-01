import type { ApplicationChannelEnum } from '../applications/application-channel.enum.js';
import type { ApplicationStatusEnum } from '../applications/application-status.enum.js';
import type { IResumeContacts } from '../resumes/resume-contacts.interface.js';
import type { ATSKindEnum } from '../sources/a-t-s-kind.enum.js';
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
  readonly profile_id: number;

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
  readonly resume_id: number;

  /**
   * File name of the resume version
   *
   * @var {string}
   */
  readonly file_name: string;

  /**
   * Contacts of the version; null — it was read before contacts were kept
   *
   * @var {IResumeContacts | null}
   */
  readonly contacts: IResumeContacts | null;
}

/**
 * The application form the agent can fill in the browser on the owner's machine
 */
export interface IVacancyApplyAutofill {
  /**
   * The applicant tracking system of the form; null — a career page of the company, the form embedded in it is looked
   * for when the page opens
   *
   * @var {ATSKindEnum | null}
   */
  readonly ats: ATSKindEnum | null;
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
   * Profiles that fit, the best verdict first
   *
   * @var {readonly IVacancyApplyProfile[]}
   */
  readonly profiles: readonly IVacancyApplyProfile[];

  /**
   * The form the agent can fill in; null — a vacancy from an e-mail with no copy on a known board, or filling is off on
   * this machine
   *
   * @var {IVacancyApplyAutofill | null}
   */
  readonly autofill: IVacancyApplyAutofill | null;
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
  readonly application_id: number;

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
  readonly applied_at: string;
}
