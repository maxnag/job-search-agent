import type { ILinkCandidate } from './link-candidate.interface.js';
import type { IListedPosition } from './listed-position.interface.js';

/**
 * What the LLM made of the links given to it
 */
export interface IListingClassification {
  /**
   * The links it took for job postings, classified, one per URL
   *
   * @var {readonly IListedPosition[]}
   */
  readonly positions: readonly IListedPosition[];

  /**
   * The links it did not take for job postings
   *
   * @var {readonly ILinkCandidate[]}
   */
  readonly notPostings: readonly ILinkCandidate[];
}
