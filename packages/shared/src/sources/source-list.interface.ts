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
  readonly source_id: number;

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
  readonly fetch_mode: SourceFetchModeEnum;

  /**
   * Switched on by the owner
   *
   * @var {boolean}
   */
  readonly is_active: boolean;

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
  readonly last_scan_at: string | null;

  /**
   * Last error of the crawler, as text from the web
   *
   * @var {string | null}
   */
  readonly last_error: string | null;

  /**
   * When its newest vacancy was first seen, ISO 8601
   *
   * @var {string | null}
   */
  readonly last_vacancy_at: string | null;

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
  readonly open_vacancies: number;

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
  readonly is_viewed: boolean;
}
