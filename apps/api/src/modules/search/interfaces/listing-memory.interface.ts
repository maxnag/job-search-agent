import type { IListedVacancy } from '../../vacancies/interfaces/listed-vacancy.interface.js';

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
   * Hashes of the links the LLM did not take for a job posting longer ago than `LISTING_LINK_FORGET_DAYS`, by URL —
   * read again
   *
   * @var {ReadonlyMap<string, string>}
   */
  readonly staleNotPostings: ReadonlyMap<string, string>;
}
