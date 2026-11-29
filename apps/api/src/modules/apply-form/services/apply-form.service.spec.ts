import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import {
  BadGatewayException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ATSKindEnum, ApplyFormFieldEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { ApplyFormErrorCodeEnum } from '../enums/apply-form-error-code.enum.js';
import { findEmbeddedForm } from '../helpers/embedded-form.helper.js';
import type { IApplyFormVacancy } from '../interfaces/apply-form-target.interface.js';
import type { IFormFiller } from '../interfaces/form-filler.interface.js';
import { ApplyFormRepository } from '../repositories/apply-form.repository.js';
import { ApplyBrowserService } from './apply-browser.service.js';
import { ApplyFormService } from './apply-form.service.js';
import { FormFillerRegistry } from './form-filler.registry.js';

vi.mock('../helpers/embedded-form.helper.js', () => ({ findEmbeddedForm: vi.fn() }));

const TIMEOUT_MS = 30_000;

const RESUME_PATH = 'profiles/1/resumes/0a1b.pdf';

const RESUME_BYTES = Buffer.from('%PDF-1.7 fictional resume');

const CONTACTS = {
  name: 'Olena Kovalenko',
  email: 'olena@example.com',
  phone: '+972 50 123 4567',
  city: 'Haifa',
  linkedin: null,
  github: null,
  links: []
};

const BOARD_VACANCY: IApplyFormVacancy = {
  url: 'https://jobs.lever.co/Contoso/1c2d3e4f',
  textURL: null,
  externalId: '1c2d3e4f',
  sourceURL: 'https://jobs.lever.co/Contoso',
  sourceMode: SourceFetchModeEnum.ATS
};

const CAREER_VACANCY: IApplyFormVacancy = {
  url: 'https://careers.fabrikam.example/jobs/backend-developer',
  textURL: null,
  externalId: null,
  sourceURL: 'https://careers.fabrikam.example/jobs',
  sourceMode: SourceFetchModeEnum.RENDERED
};

const MAIL_VACANCY: IApplyFormVacancy = {
  ...CAREER_VACANCY,
  url: 'https://www.linkedin.com/jobs/view/1',
  sourceMode: SourceFetchModeEnum.JOB_MAIL
};

const REPORT = { filled: [ApplyFormFieldEnum.EMAIL, ApplyFormFieldEnum.RESUME], missing: [ApplyFormFieldEnum.CITY] };

describe('ApplyFormService (unit)', () => {
  let storageDir: string;
  let moduleFixture: TestingModule;
  let subjectUnderTest: ApplyFormService;
  let browser: DeepMocked<ApplyBrowserService>;
  let registry: DeepMocked<FormFillerRegistry>;
  let repository: DeepMocked<ApplyFormRepository>;
  let filler: DeepMocked<IFormFiller>;
  let page: { goto: ReturnType<typeof vi.fn> };

  /**
   * Compile the service with filling turned on or off on the machine
   *
   * @param {boolean} enabled
   *
   * @returns {Promise<void>}
   */
  async function compile(enabled: boolean): Promise<void> {
    moduleFixture = await Test.createTestingModule({
      providers: [
        ApplyFormService,
        { provide: ApplyBrowserService, useValue: browser },
        { provide: FormFillerRegistry, useValue: registry },
        { provide: ApplyFormRepository, useValue: repository },
        {
          provide: ConfigService,
          useValue: createConfigMock({ APPLY_BROWSER_ENABLED: enabled, APPLY_FILL_TIMEOUT_MS: TIMEOUT_MS, STORAGE_DIR: storageDir })
        }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(ApplyFormService);
  }

  beforeAll(async () => {
    storageDir = await mkdtemp(join(tmpdir(), 'apply-form-'));
    await writeFile(join(storageDir, 'resume.pdf'), RESUME_BYTES);
  });

  afterAll(async () => {
    await rm(storageDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    page = { goto: vi.fn().mockResolvedValue(null) };
    browser = createMock<ApplyBrowserService>();
    browser.exclusive.mockImplementation(async (work: () => Promise<unknown>) => work());
    browser.openTab.mockResolvedValue(page as unknown as Page);
    filler = createMock<IFormFiller>();
    filler.fill.mockResolvedValue(REPORT);
    registry = createMock<FormFillerRegistry>();
    registry.findOne.mockReturnValue(filler);
    repository = createMock<ApplyFormRepository>();
    repository.findVacancy.mockResolvedValue(BOARD_VACANCY);
    repository.findCurrentResume.mockResolvedValue({
      resumeId: 5,
      fileName: 'olena-kovalenko.pdf',
      filePath: 'resume.pdf',
      data: { contacts: CONTACTS }
    });
    vi.mocked(findEmbeddedForm).mockReset();
    await compile(true);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('findAutofill', () => {
    it('tells the board of a posting on a board', async () => {
      await expect(subjectUnderTest.findAutofill(7)).resolves.toEqual({ ats: ATSKindEnum.LEVER });
      expect(repository.findVacancy).toHaveBeenCalledWith(7);
    });

    it('tells no board for a career page — the form is found when the page opens', async () => {
      repository.findVacancy.mockResolvedValue(CAREER_VACANCY);

      await expect(subjectUnderTest.findAutofill(7)).resolves.toEqual({ ats: null });
    });

    it.each([
      ['a vacancy from an e-mail with no copy on a board', MAIL_VACANCY],
      ['a vacancy that does not exist', undefined]
    ])('offers nothing for %s', async (_case, vacancy) => {
      repository.findVacancy.mockResolvedValue(vacancy);

      await expect(subjectUnderTest.findAutofill(7)).resolves.toBeNull();
    });

    it('offers nothing when filling is off on the machine, without reading the vacancy', async () => {
      await moduleFixture.close();
      await compile(false);

      await expect(subjectUnderTest.findAutofill(7)).resolves.toBeNull();
      expect(repository.findVacancy).not.toHaveBeenCalled();
    });
  });

  describe('fill', () => {
    it('opens the form of the board and fills it in from the contacts and the file of the current resume', async () => {
      await expect(subjectUnderTest.fill(7, 1)).resolves.toEqual({ ats: ATSKindEnum.LEVER, ...REPORT });
      expect(repository.findCurrentResume).toHaveBeenCalledWith(1);
      expect(page.goto).toHaveBeenCalledWith('https://jobs.lever.co/Contoso/1c2d3e4f/apply', {
        waitUntil: 'domcontentloaded',
        timeout: TIMEOUT_MS
      });
      expect(registry.findOne).toHaveBeenCalledWith(ATSKindEnum.LEVER);
      expect(filler.fill).toHaveBeenCalledWith(
        page,
        expect.objectContaining({
          firstName: 'Olena',
          lastName: 'Kovalenko',
          email: 'olena@example.com',
          country: 'Israel',
          resume: { name: 'olena-kovalenko.pdf', mimeType: 'application/pdf', buffer: RESUME_BYTES }
        }),
        expect.objectContaining({ formMs: TIMEOUT_MS })
      );
      expect(findEmbeddedForm).not.toHaveBeenCalled();
    });

    it('fills in the form a career page embeds, by the board of its frame', async () => {
      repository.findVacancy.mockResolvedValue(CAREER_VACANCY);
      vi.mocked(findEmbeddedForm).mockResolvedValue(ATSKindEnum.COMEET);

      await expect(subjectUnderTest.fill(7, 1)).resolves.toMatchObject({ ats: ATSKindEnum.COMEET });
      expect(page.goto).toHaveBeenCalledWith(CAREER_VACANCY.url, expect.anything());
      expect(findEmbeddedForm).toHaveBeenCalledWith(page, TIMEOUT_MS);
      expect(registry.findOne).toHaveBeenCalledWith(ATSKindEnum.COMEET);
    });

    it('fills in one form at a time', async () => {
      await subjectUnderTest.fill(7, 1);

      expect(browser.exclusive).toHaveBeenCalledTimes(1);
    });

    it('refuses when filling is off on the machine', async () => {
      await moduleFixture.close();
      await compile(false);

      await expect(subjectUnderTest.fill(7, 1)).rejects.toThrow(ConflictException);
      await expect(subjectUnderTest.fill(7, 1)).rejects.toMatchObject({
        response: { code: ApplyFormErrorCodeEnum.APPLY_BROWSER_DISABLED }
      });
      expect(browser.openTab).not.toHaveBeenCalled();
    });

    it('answers VACANCY_NOT_FOUND for a vacancy that does not exist', async () => {
      repository.findVacancy.mockResolvedValue(undefined);

      await expect(subjectUnderTest.fill(7, 1)).rejects.toThrow(NotFoundException);
      await expect(subjectUnderTest.fill(7, 1)).rejects.toMatchObject({ response: { code: ApplyFormErrorCodeEnum.VACANCY_NOT_FOUND } });
    });

    it('answers APPLY_FORM_UNSUPPORTED for a vacancy with no form it knows', async () => {
      repository.findVacancy.mockResolvedValue(MAIL_VACANCY);

      await expect(subjectUnderTest.fill(7, 1)).rejects.toThrow(UnprocessableEntityException);
      await expect(subjectUnderTest.fill(7, 1)).rejects.toMatchObject({
        response: { code: ApplyFormErrorCodeEnum.APPLY_FORM_UNSUPPORTED }
      });
    });

    it.each([
      ['a profile with no current resume', undefined],
      ['a resume with no file', { resumeId: 5, fileName: 'cv.pdf', filePath: null, data: { contacts: CONTACTS } }],
      ['a file that is gone', { resumeId: 5, fileName: 'cv.pdf', filePath: RESUME_PATH, data: { contacts: CONTACTS } }],
      ['a file outside the storage', { resumeId: 5, fileName: 'cv.pdf', filePath: '../resume.pdf', data: { contacts: CONTACTS } }]
    ])('answers APPLY_RESUME_NOT_FOUND for %s, before the browser', async (_case, resume) => {
      repository.findCurrentResume.mockResolvedValue(resume);

      await expect(subjectUnderTest.fill(7, 1)).rejects.toThrow(NotFoundException);
      await expect(subjectUnderTest.fill(7, 1)).rejects.toMatchObject({
        response: { code: ApplyFormErrorCodeEnum.APPLY_RESUME_NOT_FOUND }
      });
      expect(browser.openTab).not.toHaveBeenCalled();
    });

    it('answers APPLY_NO_CONTACTS for a resume read before contacts were kept', async () => {
      repository.findCurrentResume.mockResolvedValue({ resumeId: 5, fileName: 'cv.pdf', filePath: 'resume.pdf', data: {} });

      await expect(subjectUnderTest.fill(7, 1)).rejects.toThrow(UnprocessableEntityException);
      await expect(subjectUnderTest.fill(7, 1)).rejects.toMatchObject({ response: { code: ApplyFormErrorCodeEnum.APPLY_NO_CONTACTS } });
    });

    it('answers APPLY_BROWSER_FAILED when the browser does not start', async () => {
      browser.openTab.mockRejectedValue(new Error('Chrome is not installed'));

      await expect(subjectUnderTest.fill(7, 1)).rejects.toThrow(ServiceUnavailableException);
      await expect(subjectUnderTest.fill(7, 1)).rejects.toMatchObject({
        response: { code: ApplyFormErrorCodeEnum.APPLY_BROWSER_FAILED }
      });
    });

    it.each([
      ['the page does not open', () => page.goto.mockRejectedValue(new Error('net::ERR_NAME_NOT_RESOLVED'))],
      ['the form does not appear', () => filler.fill.mockRejectedValue(new Error('Timeout 30000ms exceeded'))],
      [
        'a career page embeds no form',
        () => {
          repository.findVacancy.mockResolvedValue(CAREER_VACANCY);
          vi.mocked(findEmbeddedForm).mockRejectedValue(new Error('Timeout 30000ms exceeded'));
        }
      ]
    ])('answers APPLY_FORM_NOT_FOUND when %s', async (_case, arrange) => {
      arrange();

      await expect(subjectUnderTest.fill(7, 1)).rejects.toThrow(BadGatewayException);
      await expect(subjectUnderTest.fill(7, 1)).rejects.toMatchObject({ response: { code: ApplyFormErrorCodeEnum.APPLY_FORM_NOT_FOUND } });
    });
  });
});
