import type { HebrewRequirementEnum } from './hebrew-requirement.enum.js';
import type { IVacancyCardMatch } from './vacancy-card.interface.js';

/**
 * A vacancy the owner copied from the page they have open
 */
export interface IPastedVacancyRequest {
  /**
   * Address of the tab, an http(s) URL
   *
   * @var {string}
   */
  readonly url: string;

  /**
   * Title of the tab
   *
   * @var {string}
   */
  readonly page_title: string;

  /**
   * The copied text
   *
   * @var {string}
   */
  readonly text: string;
}

/**
 * What the browser extension shows about a pasted vacancy: the essence, the main requirements and the verdicts
 */
export interface IPastedVacancyAnswer {
  /**
   * Vacancy id — its card in the web has it in the address
   *
   * @var {number}
   */
  readonly vacancy_id: number;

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
   * What the job is, in short
   *
   * @var {string}
   */
  readonly summary: string;

  /**
   * Required programming languages
   *
   * @var {readonly string[]}
   */
  readonly required_languages: readonly string[];

  /**
   * Programming languages that are an advantage
   *
   * @var {readonly string[]}
   */
  readonly preferred_languages: readonly string[];

  /**
   * Frameworks and tools
   *
   * @var {readonly string[]}
   */
  readonly frameworks: readonly string[];

  /**
   * Years of experience required
   *
   * @var {number | null}
   */
  readonly years_required: number | null;

  /**
   * What it asks of Hebrew
   *
   * @var {HebrewRequirementEnum | null}
   */
  readonly hebrew: HebrewRequirementEnum | null;

  /**
   * Verdict of every profile
   *
   * @var {ReadonlyArray<Omit<IVacancyCardMatch, 'notified_at'>>}
   */
  readonly matches: readonly Omit<IVacancyCardMatch, 'notified_at'>[];
}

/**
 * Why a pasted text was not analysed
 */
export interface IPastedVacancyError {
  /**
   * Code of the web or of the API
   *
   * @var {string}
   */
  readonly code: string;

  /**
   * Request id the failure is found in the logs by
   *
   * @var {string}
   */
  readonly request_id: string;
}
