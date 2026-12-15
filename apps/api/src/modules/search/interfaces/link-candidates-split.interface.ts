import type { ILinkCandidate } from './link-candidate.interface.js';
import type { IListedPosition } from './listed-position.interface.js';
import type { IListingLink } from './listing-link.interface.js';

/**
 * Links of a listing split by what an earlier scan knew of them
 */
export interface ILinkCandidatesSplit {
  /**
   * Links known not to be job postings that have not changed — not given to the LLM
   *
   * @var {readonly IListingLink[]}
   */
  readonly ignored: readonly IListingLink[];

  /**
   * Positions of duplicates read on an earlier scan whose links have not changed — not given to the LLM
   *
   * @var {readonly IListedPosition[]}
   */
  readonly remembered: readonly IListedPosition[];

  /**
   * Links the LLM reads
   *
   * @var {readonly ILinkCandidate[]}
   */
  readonly rest: readonly ILinkCandidate[];
}
