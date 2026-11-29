import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { truncateTables } from '@job-agent/db';
import { SourceFetchModeEnum } from '@job-agent/shared';

import { testDatabaseProvider } from '../../../../test/test-database.provider.js';
import { PIPELINE_TABLES, insertProfileWithResume, insertResume, insertSource, insertVacancy } from '../../../../test/vacancy-fixtures.js';
import { DatabaseService } from '../../database/services/database.service.js';
import { ApplyFormRepository } from './apply-form.repository.js';

describe('ApplyFormRepository (e2e)', () => {
  let moduleFixture: TestingModule;
  let repository: ApplyFormRepository;
  let database: DatabaseService;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ providers: [ApplyFormRepository, testDatabaseProvider()] }).compile();
    repository = moduleFixture.get(ApplyFormRepository);
    database = moduleFixture.get(DatabaseService);
  });

  beforeEach(async () => {
    await truncateTables(database.db, PIPELINE_TABLES);
  });

  afterAll(async () => {
    await moduleFixture.close();
  });

  describe('findVacancy', () => {
    it('reads where the vacancy is and how its source is read', async () => {
      const source = await insertSource(database, {
        source_url: 'https://jobs.lever.co/Contoso',
        source_fetch_mode: SourceFetchModeEnum.ATS
      });
      const vacancy = await insertVacancy(database, source.source_id, {
        vacancy_url: 'https://jobs.lever.co/Contoso/1c2d3e4f',
        vacancy_text_url: 'https://jobs.lever.co/Contoso/1c2d3e4f',
        vacancy_external_id: '1c2d3e4f'
      });

      await expect(repository.findVacancy(vacancy.vacancy_id)).resolves.toEqual({
        url: 'https://jobs.lever.co/Contoso/1c2d3e4f',
        textURL: 'https://jobs.lever.co/Contoso/1c2d3e4f',
        externalId: '1c2d3e4f',
        sourceURL: 'https://jobs.lever.co/Contoso',
        sourceMode: SourceFetchModeEnum.ATS
      });
    });

    it('finds no vacancy that does not exist', async () => {
      await expect(repository.findVacancy(999_999)).resolves.toBeUndefined();
    });
  });

  describe('findCurrentResume', () => {
    it('reads the current version of the profile, never an older one', async () => {
      const { profileId } = await insertProfileWithResume(database, 'developer', { isCurrent: false });
      const currentId = await insertResume(database, profileId);

      await expect(repository.findCurrentResume(profileId)).resolves.toEqual({
        resumeId: currentId,
        fileName: 'cv.pdf',
        filePath: 'profiles/cv.pdf',
        data: {}
      });
    });

    it('finds nothing for a profile without a current version', async () => {
      const { profileId } = await insertProfileWithResume(database, 'developer', { isCurrent: false });

      await expect(repository.findCurrentResume(profileId)).resolves.toBeUndefined();
    });
  });
});
