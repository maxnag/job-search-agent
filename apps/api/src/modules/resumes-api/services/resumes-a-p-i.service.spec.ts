import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { BadGatewayException, BadRequestException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  LanguageLevelEnum,
  ResumeImportStatusEnum,
  ResumeSortEnum,
  SkillKindEnum,
  SortOrderEnum,
  VacancyMatchVerdictEnum
} from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { VacancyMatchingService } from '../../matching/services/vacancy-matching.service.js';
import type { IExtractedResume } from '../../resume/interfaces/extracted-resume.interface.js';
import { ResumeImportOrchestrator } from '../../resume/services/resume-import.orchestrator.js';
import type { IUploadedFile } from '../interfaces/uploaded-file.interface.js';
import { ResumeListRepository } from '../repositories/resume-list.repository.js';
import { ResumesAPIService } from './resumes-a-p-i.service.js';

const PDF = Buffer.from('%PDF-1.7 fictional resume');

/**
 * An uploaded file
 *
 * @param {Buffer} buffer
 * @param {string} [originalname]
 *
 * @returns {IUploadedFile}
 */
function upload(buffer: Buffer, originalname = 'cv.pdf'): IUploadedFile {
  return { originalname, mimetype: 'application/pdf', size: buffer.length, buffer };
}

const EXTRACTED = {
  experienceYears: 12.5,
  skills: [
    { key: 'typescript', name: 'TypeScript', kind: SkillKindEnum.PROGRAMMING_LANGUAGE, years: 8, isUnknown: false, isClaimed: true },
    { key: 'java', name: 'Java', kind: SkillKindEnum.PROGRAMMING_LANGUAGE, years: 1, isUnknown: false, isClaimed: false },
    { key: 'docker', name: 'Docker', kind: SkillKindEnum.TOOL, years: 5, isUnknown: false, isClaimed: true }
  ],
  languages: [{ code: 'en', level: LanguageLevelEnum.PROFESSIONAL }]
} as unknown as IExtractedResume;

const MATCHED = {
  verdicts: { [VacancyMatchVerdictEnum.FIT]: 2, [VacancyMatchVerdictEnum.ALMOST]: 3, [VacancyMatchVerdictEnum.NO_FIT]: 40 },
  notifiableMatchIds: [11],
  unreadable: 0
};

describe('ResumesAPIService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ResumesAPIService;
  let imports: DeepMocked<ResumeImportOrchestrator>;
  let matching: DeepMocked<VacancyMatchingService>;
  let list: DeepMocked<ResumeListRepository>;
  let storageDir: string;

  beforeEach(async () => {
    storageDir = await mkdtemp(join(tmpdir(), 'resumes-api-'));
    imports = createMock<ResumeImportOrchestrator>();
    matching = createMock<VacancyMatchingService>();
    list = createMock<ResumeListRepository>();
    matching.matchProfile.mockResolvedValue(MATCHED);
    moduleFixture = await Test.createTestingModule({
      providers: [
        ResumesAPIService,
        { provide: ResumeImportOrchestrator, useValue: imports },
        { provide: VacancyMatchingService, useValue: matching },
        { provide: ResumeListRepository, useValue: list },
        { provide: ConfigService, useValue: createConfigMock({ STORAGE_DIR: storageDir }) }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(ResumesAPIService);
  });

  afterEach(async () => {
    await moduleFixture.close();
    await rm(storageDir, { recursive: true, force: true });
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('upload', () => {
    it('imports a PDF, matches the profile again and sums the skills the owner did not hide', async () => {
      imports.importContent.mockResolvedValue({
        status: ResumeImportStatusEnum.CREATED,
        profileName: 'developer',
        profileId: 3,
        resumeId: 9,
        extracted: EXTRACTED,
        hiddenSkillKeys: ['java']
      });

      const answer = await subjectUnderTest.upload(upload(PDF), 'developer');

      expect(imports.importContent).toHaveBeenCalledWith({ fileName: 'cv.pdf', content: PDF, profileName: 'developer' });
      expect(matching.matchProfile).toHaveBeenCalledWith(3);
      expect(answer).toEqual({
        status: ResumeImportStatusEnum.CREATED,
        profile: 'developer',
        resume_id: 9,
        summary: {
          experience_years: 12.5,
          skills: [
            { kind: SkillKindEnum.PROGRAMMING_LANGUAGE, count: 1 },
            { kind: SkillKindEnum.TOOL, count: 1 }
          ],
          languages: [{ code: 'en', level: LanguageLevelEnum.PROFESSIONAL }]
        },
        verdicts: MATCHED.verdicts,
        notifiable: 1
      });
    });

    it('answers no summary for a file seen before', async () => {
      imports.importContent.mockResolvedValue({
        status: ResumeImportStatusEnum.RESTORED,
        profileName: 'developer',
        profileId: 3,
        resumeId: 4,
        hiddenSkillKeys: []
      });

      await expect(subjectUnderTest.upload(upload(PDF), 'developer')).resolves.toMatchObject({ summary: null });
    });

    it('cuts what precedes the PDF header within the first 1024 bytes', async () => {
      imports.importContent.mockResolvedValue({
        status: ResumeImportStatusEnum.UNCHANGED,
        profileName: 'developer',
        profileId: 3,
        resumeId: 4,
        hiddenSkillKeys: []
      });

      await subjectUnderTest.upload(upload(Buffer.concat([Buffer.from('% a comment\n'), PDF])), 'developer');

      expect(imports.importContent).toHaveBeenCalledWith(expect.objectContaining({ content: PDF }));
    });

    it.each([
      ['no file', undefined],
      ['an empty file', upload(Buffer.alloc(0))],
      ['another extension', upload(PDF, 'cv.docx')],
      ['no PDF header at all', upload(Buffer.from('plain text'))],
      ['a header past the first 1024 bytes', upload(Buffer.concat([Buffer.alloc(1030, 32), PDF]))]
    ])('refuses %s with RESUME_FILE_INVALID', async (_case, file) => {
      await expect(subjectUnderTest.upload(file, 'developer')).rejects.toThrow(BadRequestException);
      expect(imports.importContent).not.toHaveBeenCalled();
    });

    it.each(['RESUME_FORMAT_UNSUPPORTED', 'RESUME_PDF_NO_TEXT', 'RESUME_NOT_RECOGNIZED'])(
      'answers %s for a file the import cannot read, and matches nothing',
      async code => {
        imports.importContent.mockRejectedValue(new Error(`${code}: fictional`));

        await expect(subjectUnderTest.upload(upload(PDF), 'developer')).rejects.toMatchObject({ response: { code } });
        await expect(subjectUnderTest.upload(upload(PDF), 'developer')).rejects.toThrow(UnprocessableEntityException);
        expect(matching.matchProfile).not.toHaveBeenCalled();
      }
    );

    it('passes on an answer of the API the import already made', async () => {
      imports.importContent.mockRejectedValue(new BadRequestException({ code: 'REQUEST_INVALID' }));

      await expect(subjectUnderTest.upload(upload(PDF), 'developer')).rejects.toThrow(BadRequestException);
    });

    it('answers RESUME_EXTRACTION_FAILED for a failure that is not even an error', async () => {
      imports.importContent.mockRejectedValue('timeout');

      await expect(subjectUnderTest.upload(upload(PDF), 'developer')).rejects.toMatchObject({
        response: { code: 'RESUME_EXTRACTION_FAILED' }
      });
    });

    it('answers RESUME_EXTRACTION_FAILED for any other failure of the import', async () => {
      imports.importContent.mockRejectedValue(new Error('LLM_OUTPUT_SCHEMA_INVALID: the answer does not match the schema'));

      await expect(subjectUnderTest.upload(upload(PDF), 'developer')).rejects.toThrow(BadGatewayException);
    });
  });

  describe('findFile', () => {
    it('finds the stored file of a version with its size', async () => {
      await mkdir(join(storageDir, 'profiles', '3', 'resumes'), { recursive: true });
      await writeFile(join(storageDir, 'profiles', '3', 'resumes', 'abc.pdf'), PDF);
      list.findFile.mockResolvedValue({ fileName: 'cv.pdf', filePath: 'profiles/3/resumes/abc.pdf' });

      await expect(subjectUnderTest.findFile(4)).resolves.toEqual({
        fileName: 'cv.pdf',
        path: join(storageDir, 'profiles', '3', 'resumes', 'abc.pdf'),
        size: PDF.length
      });
    });

    it.each([
      ['an unknown version', undefined],
      ['a file the disk lost', { fileName: 'cv.pdf', filePath: 'profiles/3/resumes/gone.pdf' }],
      ['a path out of the storage', { fileName: 'cv.pdf', filePath: '../../etc/passwd' }]
    ])('answers RESUME_FILE_NOT_FOUND for %s', async (_case, stored) => {
      list.findFile.mockResolvedValue(stored);

      await expect(subjectUnderTest.findFile(4)).rejects.toThrow(NotFoundException);
    });
  });

  it('answers the versions with ISO dates and the profiles', async () => {
    list.findVersions.mockResolvedValue([
      {
        resumeId: 9,
        profile: 'developer',
        fileName: 'cv.pdf',
        uploadedAt: new Date('2026-11-28T07:00:00Z'),
        isCurrent: true,
        experienceYears: 12.5,
        model: 'claude-haiku-5-5',
        hasContacts: true,
        isViewed: false
      }
    ]);
    list.findProfileNames.mockResolvedValue(['developer']);

    await expect(subjectUnderTest.findVersions({ sort: ResumeSortEnum.ID, order: SortOrderEnum.ASC })).resolves.toEqual([
      {
        resume_id: 9,
        profile: 'developer',
        file_name: 'cv.pdf',
        uploaded_at: '2026-11-28T07:00:00.000Z',
        is_current: true,
        experience_years: 12.5,
        model: 'claude-haiku-5-5',
        has_contacts: true,
        is_viewed: false
      }
    ]);
    expect(list.findVersions).toHaveBeenCalledWith({ sort: ResumeSortEnum.ID, order: SortOrderEnum.ASC });
    await expect(subjectUnderTest.findProfiles()).resolves.toEqual(['developer']);
  });
});
