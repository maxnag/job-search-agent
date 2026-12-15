import { Injectable } from '@nestjs/common';
import { and, eq, notInArray, sql } from 'drizzle-orm';

import { listingLinks } from '@job-agent/db';

import { DatabaseService } from '../../database/services/database.service.js';
import type { IListingLinksReplacement } from '../interfaces/listing-links-replacement.interface.js';
import type { ListingReadingType } from '../interfaces/listing-reading.interface.js';
import type { IStoredListingLink } from '../interfaces/stored-listing-link.interface.js';
import { type ListingReadingRowType, listingReadingSchema } from '../schemas/listing-reading.schema.js';

/**
 * Data access of the links of a source that are not its vacancies: links the LLM did not take for job postings, and
 * duplicates of other vacancies with what the LLM read of them
 */
@Injectable()
export class ListingLinkRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * The stored links of a source; a stored reading that no longer matches its schema counts as none — the link is
   * then a not posting, and goes to the LLM once its text changes or it is forgotten
   *
   * @param {number} sourceId
   *
   * @returns {Promise<IStoredListingLink[]>}
   */
  async findBySource(sourceId: number): Promise<IStoredListingLink[]> {
    const rows = await this.databaseService.db
      .select({
        url: listingLinks.listing_link_url,
        hash: listingLinks.listing_link_hash,
        readAt: listingLinks.listing_link_read_at,
        reading: listingLinks.listing_link_reading
      })
      .from(listingLinks)
      .where(eq(listingLinks.source_id, sourceId));

    return rows.map(row => ({ ...row, reading: toReading(row.reading) }));
  }

  /**
   * Store the links the LLM read on a scan that are not vacancies of the source, with their hash, their reading and the
   * time of the reading; with `forget`, the stored links of the source neither among them nor kept are deleted
   *
   * @param {IListingLinksReplacement} replacement
   *
   * @returns {Promise<void>}
   */
  async replaceForSource(replacement: IListingLinksReplacement): Promise<void> {
    const { sourceId } = replacement;
    const byURL = new Map<string, { hash: string; reading: ListingReadingRowType | null }>([
      ...replacement.notPostings.map(link => [link.url, { hash: link.hash, reading: null }] as const),
      ...replacement.duplicates.map(link => [link.url, { hash: link.hash, reading: toRow(link.reading) }] as const)
    ]);

    await this.databaseService.db.transaction(async tx => {
      if (byURL.size > 0) {
        await tx
          .insert(listingLinks)
          .values(
            [...byURL].map(([url, link]) => ({
              source_id: sourceId,
              listing_link_url: url,
              listing_link_hash: link.hash,
              listing_link_reading: link.reading
            }))
          )
          .onConflictDoUpdate({
            target: [listingLinks.source_id, listingLinks.listing_link_url],
            set: {
              listing_link_hash: sql`excluded.listing_link_hash`,
              listing_link_reading: sql`excluded.listing_link_reading`,
              listing_link_read_at: sql`now()`
            }
          });
      }

      if (!replacement.forget) {
        return;
      }

      const urls = [...new Set([...byURL.keys(), ...replacement.keptURLs])];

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

/**
 * A reading as the column stores it
 *
 * @param {ListingReadingType} reading
 *
 * @returns {ListingReadingRowType}
 */
function toRow(reading: ListingReadingType): ListingReadingRowType {
  return {
    title: reading.title,
    company: reading.company,
    country: reading.country,
    city: reading.city,
    work_mode: reading.workMode,
    role_family: reading.roleFamily,
    level: reading.level
  };
}

/**
 * The reading of a stored column; null when there is none or it does not match its schema
 *
 * @param {unknown} value
 *
 * @returns {ListingReadingType | null}
 */
function toReading(value: unknown): ListingReadingType | null {
  const parsed = listingReadingSchema.safeParse(value);

  if (!parsed.success) {
    return null;
  }

  const row = parsed.data;

  return {
    title: row.title,
    company: row.company,
    country: row.country,
    city: row.city,
    workMode: row.work_mode,
    roleFamily: row.role_family,
    level: row.level
  };
}
