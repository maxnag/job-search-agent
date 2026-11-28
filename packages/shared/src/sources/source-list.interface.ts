import type { SourceFetchModeEnum } from './source-fetch-mode.enum.js';
import type { SourceStatusEnum } from './source-status.enum.js';

/**
 * A source as the list of the web UI shows it, with what its vacancies count
 */
export interface ISourceListItem {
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
   * Last scan, ISO 8601; never for a mail source
   *
   * @var {string | null}
   */
  readonly lastScanAt: string | null;

  /**
   * Last error of the crawler, as text from the web
   *
   * @var {string | null}
   */
  readonly lastError: string | null;

  /**
   * When its newest vacancy was first seen, ISO 8601
   *
   * @var {string | null}
   */
  readonly lastVacancyAt: string | null;

  /**
   * Every vacancy, closed ones included
   *
   * @var {number}
   */
  readonly vacancies: number;

  /**
   * Vacancies not closed — in the countries asked for, if any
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
}
