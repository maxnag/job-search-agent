import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type IResumeUploadAnswer, ResumeImportStatusEnum, ResumeSortEnum, SortOrderEnum } from '@job-agent/shared';

import { resumeListQuerySchema } from '../schemas/resume-list-query.schema.js';
import { ResumesAPIService } from '../services/resumes-a-p-i.service.js';
import { ResumesController } from './resumes.controller.js';

describe('ResumesController (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ResumesController;
  let service: DeepMocked<ResumesAPIService>;
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'resumes-controller-'));
    service = createMock<ResumesAPIService>();
    moduleFixture = await Test.createTestingModule({
      controllers: [ResumesController],
      providers: [{ provide: ResumesAPIService, useValue: service }]
    }).compile();

    subjectUnderTest = moduleFixture.get(ResumesController);
  });

  afterEach(async () => {
    await moduleFixture.close();
    await rm(directory, { recursive: true, force: true });
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('answers the versions and the profiles', async () => {
    service.findVersions.mockResolvedValue([]);
    service.findProfiles.mockResolvedValue(['developer']);

    await expect(subjectUnderTest.findVersions(resumeListQuerySchema.parse({}))).resolves.toEqual([]);
    expect(service.findVersions).toHaveBeenCalledWith({ sort: ResumeSortEnum.UPLOADED_AT, order: SortOrderEnum.DESC });
    await expect(subjectUnderTest.findProfiles()).resolves.toEqual(['developer']);
  });

  it('sends the PDF of a version inline, with its type, size and name', async () => {
    const path = join(directory, 'abc.pdf');

    await writeFile(path, '%PDF-1.7');
    service.findFile.mockResolvedValue({ fileName: 'Резюме CV.pdf', path, size: 8 });

    const file = await subjectUnderTest.findFile(4);
    const headers = file.getHeaders();

    expect(headers).toEqual({
      type: 'application/pdf',
      length: 8,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent('Резюме CV.pdf')}`
    });
    file.getStream().destroy();
  });

  it('passes on a version without its file', async () => {
    service.findFile.mockRejectedValue(new NotFoundException());

    await expect(subjectUnderTest.findFile(4)).rejects.toThrow(NotFoundException);
  });

  it('uploads the file into the profile of the body', async () => {
    const answer = { status: ResumeImportStatusEnum.CREATED } as IResumeUploadAnswer;
    const file = { originalname: 'cv.pdf', mimetype: 'application/pdf', size: 8, buffer: Buffer.from('%PDF-1.7') };

    service.upload.mockResolvedValue(answer);

    await expect(subjectUnderTest.upload(file, { profile: 'developer' })).resolves.toBe(answer);
    expect(service.upload).toHaveBeenCalledWith(file, 'developer');
  });
});
