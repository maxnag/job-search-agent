import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { IEnv } from '../../../config/env.schema.js';
import { VacancyRepository } from '../../vacancies/repositories/vacancy.repository.js';
import type { IListingMemory } from '../interfaces/listing-memory.interface.js';
import type { IStoredListingLink } from '../interfaces/stored-listing-link.interface.js';
import { ListingLinkRepository } from '../repositories/listing-link.repository.js';

/**
 * What earlier scans of a source read of its listing — so a scan neither reads a known vacancy or duplicate again nor
 * gives the LLM a link it did not take for a posting
 */
@Injectable()
export class ListingMemoryService {
  /**
   * @param {VacancyRepository} vacancyRepository
   * @param {ListingLinkRepository} listingLinkRepository
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    private readonly vacancyRepository: VacancyRepository,
    private readonly listingLinkRepository: ListingLinkRepository,
    private readonly configService: ConfigService<IEnv, true>
  ) {}

  /**
   * What earlier scans of a source read of the links of its listing: its vacancies the LLM has read, its links the LLM
   * did not take for postings — within the last `LISTING_LINK_FORGET_MS`, and longer ago — and the duplicates of other
   * vacancies it read within the last `LISTING_LINK_FORGET_MS`
   *
   * @param {number} sourceId
   * @param {readonly string[]} urls Links of the listing
   *
   * @returns {Promise<IListingMemory>}
   */
  async findOne(sourceId: number, urls: readonly string[]): Promise<IListingMemory> {
    const [vacancies, links] = await Promise.all([
      this.vacancyRepository.findListedBySource(sourceId, urls),
      this.listingLinkRepository.findBySource(sourceId)
    ]);
    const readAfter = Date.now() - this.configService.get('LISTING_LINK_FORGET_MS', { infer: true });
    const isFresh = (link: IStoredListingLink): boolean => link.readAt.getTime() > readAfter;
    const notPostings = links.filter(link => link.reading === null);
    const hashes = (fresh: boolean): Map<string, string> =>
      new Map(notPostings.filter(link => isFresh(link) === fresh).map(link => [link.url, link.hash]));

    return {
      vacancies: new Map(vacancies.map(vacancy => [vacancy.url, vacancy])),
      notPostings: hashes(true),
      staleNotPostings: hashes(false),
      duplicates: new Map(
        links.flatMap(link =>
          link.reading && isFresh(link)
            ? [[link.url, { hash: link.hash, position: { ...link.reading, url: link.url, listingReadAt: link.readAt } }] as const]
            : []
        )
      ),
      storedHashes: new Map(links.map(link => [link.url, link.hash]))
    };
  }
}
