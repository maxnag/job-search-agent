import { Injectable } from '@nestjs/common';
import { and, eq, notInArray, sql } from 'drizzle-orm';

import { listingLinks } from '@job-agent/db';

import { DatabaseService } from '../../database/services/database.service.js';
import type { IListingLink } from '../interfaces/listing-link.interface.js';
import type { IStoredListingLink } from '../interfaces/stored-listing-link.interface.js';

/**
 * Data access of the links of a source the LLM did not take for job postings
 */
@Injectable()
export class ListingLinkRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * The links of a source known not to be job postings
   *
   * @param {number} sourceId
   *
   * @returns {Promise<IStoredListingLink[]>}
   */
  async findBySource(sourceId: number): Promise<IStoredListingLink[]> {
    return this.databaseService.db
      .select({ url: listingLinks.listing_link_url, hash: listingLinks.listing_link_hash, readAt: listingLinks.listing_link_read_at })
      .from(listingLinks)
      .where(eq(listingLinks.source_id, sourceId));
  }

  /**
   * Store the links the LLM read on a scan and did not take for job postings, with their hash and the time of the
   * reading; with `forget`, the stored links of the source neither among them nor kept are deleted
   *
   * @param {number} sourceId
   * @param {readonly IListingLink[]} read
   * @param {readonly string[]} keptURLs Stored links left out of the LLM on this scan
   * @param {boolean} forget False when the scan did not see the whole listing
   *
   * @returns {Promise<void>}
   */
  async replaceForSource(sourceId: number, read: readonly IListingLink[], keptURLs: readonly string[], forget: boolean): Promise<void> {
    const byURL = new Map(read.map(link => [link.url, link.hash]));

    await this.databaseService.db.transaction(async tx => {
      if (byURL.size > 0) {
        await tx
          .insert(listingLinks)
          .values([...byURL].map(([url, hash]) => ({ source_id: sourceId, listing_link_url: url, listing_link_hash: hash })))
          .onConflictDoUpdate({
            target: [listingLinks.source_id, listingLinks.listing_link_url],
            set: { listing_link_hash: sql`excluded.listing_link_hash`, listing_link_read_at: sql`now()` }
          });
      }

      if (!forget) {
        return;
      }

      const urls = [...new Set([...byURL.keys(), ...keptURLs])];

      await tx
        .delete(listingLinks)
        .where(
          urls.length > 0
            ? and(eq(listingLinks.source_id, sourceId), notInArray(listingLinks.listing_link_url, urls))
            : eq(listingLinks.source_id, sourceId)
        );
    });
  }
}
