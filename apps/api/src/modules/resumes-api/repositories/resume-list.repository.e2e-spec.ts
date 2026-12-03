import { Test, type TestingModule } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { resumes, truncateTables, viewedRecords } from '@job-agent/db';
import { ResumeSortEnum, SortOrderEnum, ViewedKindEnum } from '@job-agent/shared';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import { PIPELINE_TABLES, insertProfileWithResume, insertResume } from '../../../../test/vacancy-fixtures.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { ResumeListRepository } from './resume-list.repository.js';

describe('ResumeListRepository (e2e)', () => {
  const LATEST = { sort: ResumeSortEnum.UPLOADED_AT, order: SortOrderEnum.DESC };
  let moduleFixture: TestingModule;
  let repository: ResumeListRepository;
  let database: DatabaseService;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [ResumeListRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(ResumeListRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, [viewedRecords, ...PIPELINE_TABLES]);
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  it('lists the versions of every profile, the latest uploaded first, and the profiles by name', async () => {
    const { profileId, resumeId: older } = await insertProfileWithResume(database, 'developer', { isCurrent: false });
    const newer = await insertResume(database, profileId);

    await insertProfileWithResume(database, 'designer');
    await database.db
      .update(resumes)
      .set({ dt_create: new Date('2026-11-20T10:00:00Z') })
      .where(eq(resumes.resume_id, older));

    const versions = await repository.findVersions(LATEST);

    expect(versions.map(version => version.profile)).toEqual(['designer', 'developer', 'developer']);
    expect(versions.find(version => version.resumeId === newer)).toMatchObject({
      isCurrent: true,
      fileName: 'cv.pdf',
      experienceYears: 10
    });
    expect(versions.at(-1)).toMatchObject({ resumeId: older, isCurrent: false });
    await expect(repository.findProfileNames()).resolves.toEqual(['designer', 'developer']);
  });

  it('sorts by id in either direction and tells the opened version', async () => {
    const { profileId, resumeId: first } = await insertProfileWithResume(database, 'developer', { isCurrent: false });
    const second = await insertResume(database, profileId);

    await database.db.insert(viewedRecords).values({ viewed_record_kind: ViewedKindEnum.RESUME, viewed_record_key: String(first) });

    const ascending = await repository.findVersions({ sort: ResumeSortEnum.ID, order: SortOrderEnum.ASC });
    const descending = await repository.findVersions({ sort: ResumeSortEnum.ID, order: SortOrderEnum.DESC });

    expect(ascending.map(version => [version.resumeId, version.isViewed])).toEqual([
      [first, true],
      [second, false]
    ]);
    expect(descending.map(version => version.resumeId)).toEqual([second, first]);
  });

  it('tells which versions keep contacts', async () => {
    const { profileId, resumeId: withContacts } = await insertProfileWithResume(database, 'developer');
    const without = await insertResume(database, profileId, { isCurrent: false });

    await database.db
      .update(resumes)
      .set({
        resume_data: {
          contacts: { name: null, email: 'olena@example.com', phone: null, city: null, linkedin: null, github: null, links: [] }
        }
      })
      .where(eq(resumes.resume_id, withContacts));

    const versions = await repository.findVersions(LATEST);

    expect(versions.find(version => version.resumeId === withContacts)?.hasContacts).toBe(true);
    expect(versions.find(version => version.resumeId === without)?.hasContacts).toBe(false);
  });

  it('finds the file of a version, and nothing for a version stored without it or an unknown one', async () => {
    const { profileId, resumeId } = await insertProfileWithResume(database, 'developer');
    const withoutFile = await insertResume(database, profileId, { isCurrent: false });

    await database.db.update(resumes).set({ resume_file_path: null }).where(eq(resumes.resume_id, withoutFile));

    await expect(repository.findFile(resumeId)).resolves.toEqual({ fileName: 'cv.pdf', filePath: 'profiles/cv.pdf' });
    await expect(repository.findFile(withoutFile)).resolves.toBeUndefined();
    await expect(repository.findFile(999_999)).resolves.toBeUndefined();
  });
});
