import type { IProfilePreferencesEntry } from './profile-preferences-entry.interface.js';
import type { IScanSourceRequest } from './scan-source-request.interface.js';
import type { SourceRowType } from './source-row.interface.js';

/**
 * What a listing reader knows of the scan when it reads what it fetched
 */
export interface IListingReadContext {
  /**
   * Source scanned
   *
   * @var {SourceRowType}
   */
  readonly source: SourceRowType;

  /**
   * Request of the scan
   *
   * @var {IScanSourceRequest}
   */
  readonly request: IScanSourceRequest;

  /**
   * Profiles the positions are screened for
   *
   * @var {readonly IProfilePreferencesEntry[]}
   */
  readonly profiles: readonly IProfilePreferencesEntry[];

  /**
   * Whether the source has open vacancies — an answer naming no posting is then taken for a failure of the model; false
   * for a listing that closes nothing, which is not asked
   *
   * @var {boolean}
   */
  readonly hasOpenVacancies: boolean;

  /**
   * Whether the source is switched off now — a reader asks before a costly step of its own; a forced scan answers false
   *
   * @returns {Promise<boolean>}
   */
  isSwitchedOff(): Promise<boolean>;
}
