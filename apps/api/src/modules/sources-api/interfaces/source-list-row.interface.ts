import type { ATSKindEnum, ATSRegionEnum, SourceCandidateStatusEnum, SourceFetchModeEnum, SourceStatusEnum } from '@job-agent/shared';

/**
 * A source with what its vacancies count, as the repository reads it
 */
export interface ISourceListRow {
  /**
   * Source id
   *
   * @var {number}
   */
  readonly sourceId: number;

  /**
   * Name
   *
   * @var {string}
   */
  readonly name: string;

  /**
   * Listing page, board or mail domain
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * How its listing is loaded
   *
   * @var {SourceFetchModeEnum}
   */
  readonly fetchMode: SourceFetchModeEnum;

  /**
   * Switched on by the owner
   *
   * @var {boolean}
   */
  readonly isActive: boolean;

  /**
   * Status set by the crawler
   *
   * @var {SourceStatusEnum}
   */
  readonly status: SourceStatusEnum;

  /**
   * Last scan
   *
   * @var {Date | null}
   */
  readonly lastScanAt: Date | null;

  /**
   * Last error of the crawler
   *
   * @var {string | null}
   */
  readonly lastError: string | null;

  /**
   * When its newest vacancy was first seen
   *
   * @var {Date | null}
   */
  readonly lastVacancyAt: Date | null;

  /**
   * Every vacancy
   *
   * @var {number}
   */
  readonly vacancies: number;

  /**
   * Vacancies not closed
   *
   * @var {number}
   */
  readonly openVacancies: number;

  /**
   * Open vacancies that fit some profile
   *
   * @var {number}
   */
  readonly fit: number;

  /**
   * Open vacancies that almost fit some profile and fit none
   *
   * @var {number}
   */
  readonly almost: number;

  /**
   * The owner opened it
   *
   * @var {boolean}
   */
  readonly isViewed: boolean;
}

/**
 * A discovery candidate with the source it became, as the repository reads it
 */
export interface ISourceCandidateRow {
  /**
   * Candidate id
   *
   * @var {number}
   */
  readonly sourceCandidateId: number;

  /**
   * Applicant tracking system
   *
   * @var {ATSKindEnum}
   */
  readonly atsKind: ATSKindEnum;

  /**
   * The region of the system that keeps the board
   *
   * @var {ATSRegionEnum}
   */
  readonly atsRegion: ATSRegionEnum;

  /**
   * The board within it
   *
   * @var {string}
   */
  readonly board: string;

  /**
   * Company
   *
   * @var {string}
   */
  readonly company: string;

  /**
   * State
   *
   * @var {SourceCandidateStatusEnum}
   */
  readonly status: SourceCandidateStatusEnum;

  /**
   * Positions on the board
   *
   * @var {number}
   */
  readonly positions: number;

  /**
   * Positions the profiles want
   *
   * @var {number}
   */
  readonly matching: number;

  /**
   * Positions of an unknown place
   *
   * @var {number}
   */
  readonly unknown: number;

  /**
   * A few matching titles
   *
   * @var {string[]}
   */
  readonly examples: string[];

  /**
   * Last checked
   *
   * @var {Date}
   */
  readonly checkedAt: Date;

  /**
   * When its card was queued
   *
   * @var {Date | null}
   */
  readonly notifiedAt: Date | null;

  /**
   * Id of the source it became
   *
   * @var {number | null}
   */
  readonly sourceId: number | null;

  /**
   * Name of the source it became
   *
   * @var {string | null}
   */
  readonly sourceName: string | null;

  /**
   * The owner opened it
   *
   * @var {boolean}
   */
  readonly isViewed: boolean;
}
