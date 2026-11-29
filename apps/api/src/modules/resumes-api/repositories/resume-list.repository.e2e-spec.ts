import { Test, type TestingModule } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { resumes, truncateTables } from '@job-agent/db';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import { PIPELINE_TABLES, insertProfileWithResume, insertResume } from '../../../../test/vacancy-fixtures.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { ResumeListRepository } from './resume-list.repository.js';

describe('ResumeListRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: ResumeListRepository;
  let database: DatabaseService;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [ResumeListRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(ResumeListRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, PIPELINE_TABLES);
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

    const versions = await repository.findVersions();

    expect(versions.map(version => version.profile)).toEqual(['designer', 'developer', 'developer']);
    expect(versions.find(version => version.resumeId === newer)).toMatchObject({
      isCurrent: true,
      fileName: 'cv.pdf',
      experienceYears: 10
    });
    expect(versions.at(-1)).toMatchObject({ resumeId: older, isCurrent: false });
    await expect(repository.findProfileNames()).resolves.toEqual(['designer', 'developer']);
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

    const versions = await repository.findVersions();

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
