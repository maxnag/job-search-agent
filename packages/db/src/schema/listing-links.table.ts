import { integer, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';

import { timestampColumns } from '../columns/timestamp.columns.js';
import { sources } from './sources.table.js';

/**
 * Links of a source the LLM read at the listing step and did not take for a job posting — navigation, a blog post, a
 * general application. `listing_link_hash` is the hash of the text of the link and of the text around it, as the LLM
 * saw them: while it is the same, the link is not given to the LLM again. `listing_link_read_at` is when the LLM last
 * read it — a link read longer ago than `LISTING_LINK_FORGET_DAYS` goes to the LLM again, so a posting the LLM missed is
 * not missed for good. A link gone from the listing is forgotten
 */
export const listingLinks = pgTable(
  'listing_links',
  {
    listing_link_id: integer('listing_link_id').primaryKey().generatedAlwaysAsIdentity(),
    source_id: integer('source_id')
      .notNull()
      .references(() => sources.source_id, { onDelete: 'cascade' }),
    listing_link_url: text('listing_link_url').notNull(),
    listing_link_hash: text('listing_link_hash').notNull(),
    listing_link_read_at: timestamp('listing_link_read_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestampColumns()
  },
  table => [unique('listing_links_source_id_url_uq').on(table.source_id, table.listing_link_url)]
);
