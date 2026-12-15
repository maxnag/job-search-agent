import type { IListedVacancy } from '../../vacancies/interfaces/listed-vacancy.interface.js';
import type { IRememberedPosition } from './remembered-position.interface.js';

/**
 * What the earlier scans of a source left of the LLM readings of its listing
 */
export interface IListingMemory {
  /**
   * Vacancies of the source the LLM has read, by URL
   *
   * @var {ReadonlyMap<string, IListedVacancy>}
   */
  readonly vacancies: ReadonlyMap<string, IListedVacancy>;

  /**
   * Hashes of the links the LLM did not take for a job posting, by URL
   *
   * @var {ReadonlyMap<string, string>}
   */
  readonly notPostings: ReadonlyMap<string, string>;

  /**
   * Hashes of the links the LLM did not take for a job posting longer ago than `LISTING_LINK_FORGET_MS`, by URL — read again
   *
   * @var {ReadonlyMap<string, string>}
   */
  readonly staleNotPostings: ReadonlyMap<string, string>;

  /**
   * Duplicates of other vacancies the LLM read within the last `LISTING_LINK_FORGET_MS`, by URL — taken as positions
   * while their link has the same hash
   *
   * @var {ReadonlyMap<string, IRememberedPosition>}
   */
  readonly duplicates: ReadonlyMap<string, IRememberedPosition>;

  /**
   * Hashes of every stored link, whenever read, by URL — tells a new link from a changed one
   *
   * @var {ReadonlyMap<string, string>}
   */
  readonly storedHashes: ReadonlyMap<string, string>;
}
