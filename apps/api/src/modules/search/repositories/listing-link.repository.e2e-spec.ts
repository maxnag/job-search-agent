import { Test, type TestingModule } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { listingLinks, sources, truncateTables } from '@job-agent/db';
import { RoleFamilyEnum, SeniorityLevelEnum, WorkModeEnum } from '@job-agent/shared';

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

    await repository.replaceForSource({ sourceId: sourceId, notPostings: [ABOUT, BLOG], duplicates: [], keptURLs: [], forget: true });
    await repository.replaceForSource({ sourceId: other, notPostings: [TEAM], duplicates: [], keptURLs: [], forget: true });

    const links = await repository.findBySource(sourceId);

    expect(links.map(({ url, hash }) => ({ url, hash })).toSorted((a, b) => a.url.localeCompare(b.url))).toEqual([ABOUT, BLOG]);
    expect(links.every(link => link.readAt instanceof Date)).toBe(true);
    await expect(storedURLs(other)).resolves.toEqual([TEAM.url]);
  });

  it('replaces the hash of a link read again and refreshes the time of its reading', async () => {
    const earlier = new Date('2026-11-01T10:00:00Z');

    await repository.replaceForSource({ sourceId: sourceId, notPostings: [ABOUT], duplicates: [], keptURLs: [], forget: true });
    await database.db.update(listingLinks).set({ listing_link_read_at: earlier });
    await repository.replaceForSource({
      sourceId: sourceId,
      notPostings: [{ ...ABOUT, hash: 'd'.repeat(64) }],
      duplicates: [],
      keptURLs: [],
      forget: true
    });

    const [link] = await repository.findBySource(sourceId);

    expect(link?.hash).toBe('d'.repeat(64));
    expect(link?.readAt.getTime()).toBeGreaterThan(earlier.getTime());
  });

  it('forgets the links neither read nor kept, and keeps the ones left out of the LLM', async () => {
    await repository.replaceForSource({ sourceId: sourceId, notPostings: [ABOUT, BLOG, TEAM], duplicates: [], keptURLs: [], forget: true });
    await repository.replaceForSource({ sourceId: sourceId, notPostings: [BLOG], duplicates: [], keptURLs: [ABOUT.url], forget: true });

    await expect(storedURLs(sourceId)).resolves.toEqual([ABOUT.url, BLOG.url]);
  });

  it('forgets nothing without forget, and every link of the source with nothing read or kept', async () => {
    const other = (await insertSource(database)).source_id;

    await repository.replaceForSource({ sourceId: sourceId, notPostings: [ABOUT, BLOG], duplicates: [], keptURLs: [], forget: true });
    await repository.replaceForSource({ sourceId: other, notPostings: [TEAM], duplicates: [], keptURLs: [], forget: true });
    await repository.replaceForSource({ sourceId: sourceId, notPostings: [], duplicates: [], keptURLs: [], forget: false });

    await expect(storedURLs(sourceId)).resolves.toEqual([ABOUT.url, BLOG.url]);

    await repository.replaceForSource({ sourceId: sourceId, notPostings: [], duplicates: [], keptURLs: [], forget: true });

    await expect(storedURLs(sourceId)).resolves.toEqual([]);
    await expect(storedURLs(other)).resolves.toEqual([TEAM.url]);
  });

  it('stores a link named twice in one scan once, with the last hash', async () => {
    await repository.replaceForSource({
      sourceId: sourceId,
      notPostings: [ABOUT, { ...ABOUT, hash: 'e'.repeat(64) }],
      duplicates: [],
      keptURLs: [],
      forget: true
    });

    await expect(repository.findBySource(sourceId)).resolves.toEqual([expect.objectContaining({ url: ABOUT.url, hash: 'e'.repeat(64) })]);
  });

  it('stores a duplicate with its reading, and a not posting read again over it without one', async () => {
    const reading = {
      title: 'QA Engineer',
      company: 'Contoso',
      country: 'IL',
      city: 'Haifa',
      workMode: WorkModeEnum.HYBRID,
      roleFamily: RoleFamilyEnum.QA,
      level: SeniorityLevelEnum.SENIOR
    };

    await repository.replaceForSource({ sourceId, notPostings: [ABOUT], duplicates: [{ ...TEAM, reading }], keptURLs: [], forget: true });

    const stored = await repository.findBySource(sourceId);

    expect(stored.find(link => link.url === TEAM.url)?.reading).toEqual(reading);
    expect(stored.find(link => link.url === ABOUT.url)?.reading).toBeNull();
    await expect(
      database.db
        .select({ reading: listingLinks.listing_link_reading })
        .from(listingLinks)
        .where(eq(listingLinks.listing_link_url, TEAM.url))
    ).resolves.toEqual([
      {
        reading: {
          title: 'QA Engineer',
          company: 'Contoso',
          country: 'IL',
          city: 'Haifa',
          work_mode: 'hybrid',
          role_family: 'qa',
          level: 'senior'
        }
      }
    ]);

    await repository.replaceForSource({ sourceId, notPostings: [TEAM], duplicates: [], keptURLs: [ABOUT.url], forget: true });

    await expect(repository.findBySource(sourceId)).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ url: TEAM.url, reading: null })])
    );
  });

  it('reads a stored reading that no longer matches its schema as none', async () => {
    await repository.replaceForSource({ sourceId, notPostings: [ABOUT], duplicates: [], keptURLs: [], forget: true });
    await database.db.update(listingLinks).set({ listing_link_reading: { title: '' } });

    await expect(repository.findBySource(sourceId)).resolves.toEqual([expect.objectContaining({ url: ABOUT.url, reading: null })]);
  });

  it('drops the links of a deleted source', async () => {
    await repository.replaceForSource({ sourceId: sourceId, notPostings: [ABOUT], duplicates: [], keptURLs: [], forget: true });
    await database.db.delete(sources).where(eq(sources.source_id, sourceId));

    await expect(database.db.select().from(listingLinks)).resolves.toEqual([]);
  });
});
