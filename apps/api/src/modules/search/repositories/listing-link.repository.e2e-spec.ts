import { Test, type TestingModule } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { listingLinks, sources, truncateTables } from '@job-agent/db';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import { PIPELINE_TABLES, insertSource } from '../../../../test/vacancy-fixtures.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { ListingLinkRepository } from './listing-link.repository.js';

const ABOUT = { url: 'https://careers.example.com/about', hash: 'a'.repeat(64) };

const BLOG = { url: 'https://careers.example.com/blog', hash: 'b'.repeat(64) };

const TEAM = { url: 'https://careers.example.com/team', hash: 'c'.repeat(64) };

describe('ListingLinkRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: ListingLinkRepository;
  let database: DatabaseService;
  let sourceId: number;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [ListingLinkRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(ListingLinkRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, PIPELINE_TABLES);
    sourceId = (await insertSource(database)).source_id;
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  /**
   * URLs of the stored links of a source, sorted
   *
   * @param {number} id
   *
   * @returns {Promise<string[]>}
   */
  async function storedURLs(id: number): Promise<string[]> {
    return (await repository.findBySource(id)).map(link => link.url).toSorted((a, b) => a.localeCompare(b));
  }

  it('stores the links of a source with their hash and the time of the reading, and finds only its own', async () => {
    const other = (await insertSource(database)).source_id;

    await repository.replaceForSource(sourceId, [ABOUT, BLOG], [], true);
    await repository.replaceForSource(other, [TEAM], [], true);

    const links = await repository.findBySource(sourceId);

    expect(links.map(({ url, hash }) => ({ url, hash })).toSorted((a, b) => a.url.localeCompare(b.url))).toEqual([ABOUT, BLOG]);
    expect(links.every(link => link.readAt instanceof Date)).toBe(true);
    await expect(storedURLs(other)).resolves.toEqual([TEAM.url]);
  });

  it('replaces the hash of a link read again and refreshes the time of its reading', async () => {
    const earlier = new Date('2026-11-01T10:00:00Z');

    await repository.replaceForSource(sourceId, [ABOUT], [], true);
    await database.db.update(listingLinks).set({ listing_link_read_at: earlier });
    await repository.replaceForSource(sourceId, [{ ...ABOUT, hash: 'd'.repeat(64) }], [], true);

    const [link] = await repository.findBySource(sourceId);

    expect(link?.hash).toBe('d'.repeat(64));
    expect(link?.readAt.getTime()).toBeGreaterThan(earlier.getTime());
  });

  it('forgets the links neither read nor kept, and keeps the ones left out of the LLM', async () => {
    await repository.replaceForSource(sourceId, [ABOUT, BLOG, TEAM], [], true);
    await repository.replaceForSource(sourceId, [BLOG], [ABOUT.url], true);

    await expect(storedURLs(sourceId)).resolves.toEqual([ABOUT.url, BLOG.url]);
  });

  it('forgets nothing without forget, and every link of the source with nothing read or kept', async () => {
    const other = (await insertSource(database)).source_id;

    await repository.replaceForSource(sourceId, [ABOUT, BLOG], [], true);
    await repository.replaceForSource(other, [TEAM], [], true);
    await repository.replaceForSource(sourceId, [], [], false);

    await expect(storedURLs(sourceId)).resolves.toEqual([ABOUT.url, BLOG.url]);

    await repository.replaceForSource(sourceId, [], [], true);

    await expect(storedURLs(sourceId)).resolves.toEqual([]);
    await expect(storedURLs(other)).resolves.toEqual([TEAM.url]);
  });

  it('stores a link named twice in one scan once, with the last hash', async () => {
    await repository.replaceForSource(sourceId, [ABOUT, { ...ABOUT, hash: 'e'.repeat(64) }], [], true);

    await expect(repository.findBySource(sourceId)).resolves.toEqual([expect.objectContaining({ url: ABOUT.url, hash: 'e'.repeat(64) })]);
  });

  it('drops the links of a deleted source', async () => {
    await repository.replaceForSource(sourceId, [ABOUT], [], true);
    await database.db.delete(sources).where(eq(sources.source_id, sourceId));

    await expect(database.db.select().from(listingLinks)).resolves.toEqual([]);
  });
});
