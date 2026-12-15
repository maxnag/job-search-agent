import { createHash } from 'node:crypto';

import type { IListedVacancy } from '../../vacancies/interfaces/listed-vacancy.interface.js';
import type { IAskedLinks } from '../interfaces/asked-links.interface.js';
import type { ILinkCandidate } from '../interfaces/link-candidate.interface.js';
import type { ILinkCandidatesSplit } from '../interfaces/link-candidates-split.interface.js';
import type { IListedPosition } from '../interfaces/listed-position.interface.js';
import type { IListingLink } from '../interfaces/listing-link.interface.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import type { ListingReadingType } from '../interfaces/listing-reading.interface.js';
import type { IRememberedPosition } from '../interfaces/remembered-position.interface.js';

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
 * The position of a duplicate an earlier scan read, when its link has not changed since
 *
 * @param {IListingLink} link The link as this scan sees it
 * @param {ReadonlyMap<string, IRememberedPosition>} duplicates
 *
 * @returns {IListedPosition | undefined}
 */
export function rememberedDuplicate(link: IListingLink, duplicates: ReadonlyMap<string, IRememberedPosition>): IListedPosition | undefined {
  const remembered = duplicates.get(link.url);

  return remembered?.hash === link.hash ? remembered.position : undefined;
}

/**
 * The links of a listing split by the memory: the duplicates and the links known not to be job postings that have not
 * changed since an earlier scan, and the rest — the links the LLM reads
 *
 * @param {readonly ILinkCandidate[]} candidates Links that are not known vacancies of the source
 * @param {IListingMemory} memory
 *
 * @returns {ILinkCandidatesSplit}
 */
export function splitByMemory(candidates: readonly ILinkCandidate[], memory: IListingMemory): ILinkCandidatesSplit {
  const ignored: IListingLink[] = [];
  const remembered: IListedPosition[] = [];
  const rest: ILinkCandidate[] = [];

  for (const candidate of candidates) {
    const link = listingLink(candidate);
    const duplicate = rememberedDuplicate(link, memory.duplicates);

    if (duplicate) {
      remembered.push(duplicate);
    } else if (memory.notPostings.get(link.url) === link.hash) {
      ignored.push(link);
    } else {
      rest.push(candidate);
    }
  }

  return { ignored, remembered, rest };
}

/**
 * How many of the links given to the LLM the memory did not have, and how many it had with another text
 *
 * @param {readonly IListingLink[]} links
 * @param {ReadonlyMap<string, string>} storedHashes
 *
 * @returns {IAskedLinks}
 */
export function askedLinks(links: readonly IListingLink[], storedHashes: ReadonlyMap<string, string>): IAskedLinks {
  let askedNew = 0;
  let askedChanged = 0;

  for (const link of links) {
    const stored = storedHashes.get(link.url);

    if (stored === undefined) {
      askedNew++;
    } else if (stored !== link.hash) {
      askedChanged++;
    }
  }

  return { askedNew, askedChanged };
}

/**
 * What the LLM read of a position, as the memory of a duplicate keeps it
 *
 * @param {IListedPosition} position
 *
 * @returns {ListingReadingType}
 */
export function listingReading(position: IListedPosition): ListingReadingType {
  return {
    title: position.title,
    company: position.company,
    country: position.country,
    city: position.city,
    workMode: position.workMode,
    roleFamily: position.roleFamily,
    level: position.level
  };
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
