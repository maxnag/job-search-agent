import { createHash } from 'node:crypto';

import type { IListedVacancy } from '../../vacancies/interfaces/listed-vacancy.interface.js';
import type { ILinkCandidate } from '../interfaces/link-candidate.interface.js';
import type { ILinkCandidatesSplit } from '../interfaces/link-candidates-split.interface.js';
import type { IListedPosition } from '../interfaces/listed-position.interface.js';
import type { IListingLink } from '../interfaces/listing-link.interface.js';

/**
 * Separator of the text of a link and the text around it in the hashed value
 *
 * @type {string}
 */
const HASH_SEPARATOR = '\n';

/**
 * A link as the LLM saw it: its URL and the hash of its text and of the text around it
 *
 * @param {ILinkCandidate} candidate
 *
 * @returns {IListingLink}
 */
export function listingLink(candidate: ILinkCandidate): IListingLink {
  const hash = createHash('sha256').update(`${candidate.text}${HASH_SEPARATOR}${candidate.context}`).digest('hex');

  return { url: candidate.url, hash };
}

/**
 * The links an earlier scan left out as not job postings and that have not changed since, and the rest
 *
 * @param {readonly ILinkCandidate[]} candidates
 * @param {ReadonlyMap<string, string>} notPostings Hashes of the links known not to be job postings, by URL
 *
 * @returns {ILinkCandidatesSplit}
 */
export function withoutKnownNotPostings(
  candidates: readonly ILinkCandidate[],
  notPostings: ReadonlyMap<string, string>
): ILinkCandidatesSplit {
  const ignored: IListingLink[] = [];
  const rest: ILinkCandidate[] = [];

  for (const candidate of candidates) {
    const link = listingLink(candidate);

    if (notPostings.get(link.url) === link.hash) {
      ignored.push(link);
    } else {
      rest.push(candidate);
    }
  }

  return { ignored, rest };
}

/**
 * A vacancy the LLM read on an earlier scan as the position of this one
 *
 * @param {IListedVacancy} vacancy
 *
 * @returns {IListedPosition}
 */
export function storedPosition(vacancy: IListedVacancy): IListedPosition {
  return {
    url: vacancy.url,
    title: vacancy.title,
    company: vacancy.company,
    country: vacancy.country,
    city: vacancy.city,
    workMode: vacancy.workMode,
    roleFamily: vacancy.roleFamily,
    level: vacancy.level,
    listingReadAt: vacancy.listingReadAt
  };
}
