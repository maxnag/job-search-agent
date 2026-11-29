import type { ATSKindEnum, SourceFetchModeEnum } from '@job-agent/shared';

/**
 * What tells where the application form of a vacancy is: its links and the board of its source
 */
export interface IApplyFormVacancy {
  /**
   * Link of the vacancy
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * Link of its copy on the board of the company, for a vacancy whose own page is never opened
   *
   * @var {string | null}
   */
  readonly textURL: string | null;

  /**
   * Id of the position on the board of its source
   *
   * @var {string | null}
   */
  readonly externalId: string | null;

  /**
   * Link of the source — the board itself for a source read through an applicant tracking system
   *
   * @var {string}
   */
  readonly sourceURL: string;

  /**
   * How the source is read
   *
   * @var {SourceFetchModeEnum}
   */
  readonly sourceMode: SourceFetchModeEnum;
}

/**
 * The page with the application form of a vacancy: on a board of a known applicant tracking system, or a career page
 * of the company the form is embedded in
 */
export interface IApplyFormTarget {
  /**
   * The applicant tracking system; null — a career page of the company, the form embedded in it is told when the page
   * opens
   *
   * @var {ATSKindEnum | null}
   */
  readonly kind: ATSKindEnum | null;

  /**
   * The page the form is on
   *
   * @var {string}
   */
  readonly url: string;
}
