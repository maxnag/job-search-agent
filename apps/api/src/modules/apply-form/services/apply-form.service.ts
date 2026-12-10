import { readFile } from 'node:fs/promises';

import {
  BadGatewayException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Page } from 'playwright';

import type { IApplyFormAnswer, IVacancyApplyAutofill } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { readResumeContacts } from '../../resume/helpers/resume-contacts.helper.js';
import { storagePath } from '../../resume/helpers/storage-path.helper.js';
import { ApplyFormErrorCodeEnum } from '../enums/apply-form-error-code.enum.js';
import { applyFormTarget } from '../helpers/apply-form-target.helper.js';
import { findEmbeddedForm } from '../helpers/embedded-form.helper.js';
import { formFillInput } from '../helpers/form-fill-input.helper.js';
import { formFillLimits } from '../helpers/form-fill-limits.helper.js';
import type { IFormFillFile } from '../interfaces/form-filler.interface.js';
import { ApplyFormRepository } from '../repositories/apply-form.repository.js';
import { ApplyBrowserService } from './apply-browser.service.js';
import { FormFillerRegistry } from './form-filler.registry.js';

/**
 * Media type of resume file — resumes are imported from PDF
 *
 * @type {string}
 */
const RESUME_MIME_TYPE = 'application/pdf';

/**
 * Fills in the application form of a vacancy in the visible browser on the owner's machine, from the current resume
 * of a profile — and stops: the owner checks the form, solves a captcha and sends it, then chooses *Applied*
 */
@Injectable()
export class ApplyFormService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(ApplyFormService.name);

  /**
   * @param {ApplyBrowserService} applyBrowserService
   * @param {FormFillerRegistry} formFillerRegistry
   * @param {ApplyFormRepository} applyFormRepository
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    private readonly applyBrowserService: ApplyBrowserService,
    private readonly formFillerRegistry: FormFillerRegistry,
    private readonly applyFormRepository: ApplyFormRepository,
    private readonly configService: ConfigService<IEnv, true>
  ) {}

  /**
   * The form of a vacancy the agent can fill in — `ats` null for a career page, its embedded form is told when it
   * opens; null — filling is off on this machine, or a vacancy from an e-mail with no copy on a known board
   *
   * @param {number} vacancyId
   *
   * @returns {Promise<IVacancyApplyAutofill | null>}
   */
  async findAutofill(vacancyId: number): Promise<IVacancyApplyAutofill | null> {
    if (!this.configService.get('APPLY_BROWSER_ENABLED', { infer: true })) {
      return null;
    }

    const vacancy = await this.applyFormRepository.findVacancy(vacancyId);
    const target = vacancy ? applyFormTarget(vacancy) : undefined;

    return target ? { ats: target.kind } : null;
  }

  /**
   * Open the form of a vacancy in a new tab and fill it in from the current resume of a profile; on a career page the
   * form of a board embedded in it is found first
   *
   * @param {number} vacancyId
   * @param {number} profileId
   *
   * @throws {ConflictException} `APPLY_BROWSER_DISABLED` if filling is off on this machine
   * @throws {NotFoundException} `VACANCY_NOT_FOUND`, or `APPLY_RESUME_NOT_FOUND` if the profile has no resume file
   * @throws {UnprocessableEntityException} `APPLY_FORM_UNSUPPORTED`, or `APPLY_NO_CONTACTS` for a version without them
   * @throws {ServiceUnavailableException} `APPLY_BROWSER_FAILED` if the browser does not start
   * @throws {BadGatewayException} `APPLY_FORM_NOT_FOUND` if the form does not appear, or a career page embeds none — the
   * tab stays open
   *
   * @returns {Promise<IApplyFormAnswer>}
   */
  async fill(vacancyId: number, profileId: number): Promise<IApplyFormAnswer> {
    if (!this.configService.get('APPLY_BROWSER_ENABLED', { infer: true })) {
      throw new ConflictException({
        code: ApplyFormErrorCodeEnum.APPLY_BROWSER_DISABLED,
        message: 'Filling in forms is off on this machine'
      });
    }

    const vacancy = await this.applyFormRepository.findVacancy(vacancyId);

    if (!vacancy) {
      throw new NotFoundException({ code: ApplyFormErrorCodeEnum.VACANCY_NOT_FOUND, message: `There is no vacancy ${vacancyId}` });
    }

    const target = applyFormTarget(vacancy);

    if (!target) {
      throw new UnprocessableEntityException({
        code: ApplyFormErrorCodeEnum.APPLY_FORM_UNSUPPORTED,
        message: `Vacancy ${vacancyId} has no form of a supported applicant tracking system`
      });
    }

    const { contacts, file } = await this.resume(profileId);
    const input = formFillInput(contacts, file);
    const timeoutMs = this.configService.get('APPLY_FILL_TIMEOUT_MS', { infer: true });

    const { ats, report } = await this.applyBrowserService.exclusive(async () => {
      const page = await this.openTab();

      try {
        await page.goto(target.url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });

        const kind = target.kind ?? (await findEmbeddedForm(page, timeoutMs));

        return { ats: kind, report: await this.formFillerRegistry.findOne(kind).fill(page, input, formFillLimits(timeoutMs)) };
      } catch (error) {
        this.logger.warn({ message: 'Apply form not found', vacancy_id: vacancyId, ats: target.kind, reason: (error as Error).message });

        throw new BadGatewayException({
          code: ApplyFormErrorCodeEnum.APPLY_FORM_NOT_FOUND,
          message: `The form of vacancy ${vacancyId} did not appear — the position may be closed`
        });
      }
    });

    this.logger.log({
      message: 'Apply form filled',
      vacancy_id: vacancyId,
      ats,
      embedded: target.kind === null,
      filled: report.filled,
      missing: report.missing
    });

    if (report.missing.length > 0) {
      this.logger.warn({ message: 'Apply form fields not found', vacancy_id: vacancyId, ats, missing: report.missing });
    }

    return { ats, filled: report.filled, missing: report.missing };
  }

  /**
   * A tab of the browser window
   *
   * @throws {ServiceUnavailableException} `APPLY_BROWSER_FAILED` if the browser does not start
   *
   * @returns {Promise<Page>}
   */
  private async openTab(): Promise<Page> {
    try {
      return await this.applyBrowserService.openTab();
    } catch (error) {
      this.logger.error('Apply browser failed to start', (error as Error).stack);

      throw new ServiceUnavailableException({ code: ApplyFormErrorCodeEnum.APPLY_BROWSER_FAILED, message: 'The browser did not start' });
    }
  }

  /**
   * The contacts and the file of the current resume of a profile
   *
   * @param {number} profileId
   *
   * @throws {NotFoundException} `APPLY_RESUME_NOT_FOUND` if the profile has no current version or its file is gone
   * @throws {UnprocessableEntityException} `APPLY_NO_CONTACTS` if the version was read before contacts were kept
   *
   * @returns {Promise<{ contacts: NonNullable<ReturnType<typeof readResumeContacts>>; file: IFormFillFile }>}
   */
  private async resume(profileId: number): Promise<{ contacts: NonNullable<ReturnType<typeof readResumeContacts>>; file: IFormFillFile }> {
    const resume = await this.applyFormRepository.findCurrentResume(profileId);
    const path = resume?.filePath ? storagePath(this.configService.get('STORAGE_DIR', { infer: true }), resume.filePath) : undefined;
    const buffer = path ? await readFile(path).catch(() => undefined) : undefined;

    if (!resume || !buffer) {
      throw new NotFoundException({
        code: ApplyFormErrorCodeEnum.APPLY_RESUME_NOT_FOUND,
        message: `Profile ${profileId} has no resume file`
      });
    }

    const contacts = readResumeContacts(resume.data);

    if (!contacts) {
      throw new UnprocessableEntityException({
        code: ApplyFormErrorCodeEnum.APPLY_NO_CONTACTS,
        message: `Resume ${resume.resumeId} has no contacts — upload it again`
      });
    }

    return { contacts, file: { name: resume.fileName, mimeType: RESUME_MIME_TYPE, buffer } };
  }
}
