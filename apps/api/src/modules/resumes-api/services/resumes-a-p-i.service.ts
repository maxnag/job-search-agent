import { stat } from 'node:fs/promises';
import { basename } from 'node:path';

import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  type IResumeUploadAnswer,
  type IResumeUploadSummary,
  type IResumeVersion,
  type ResumeSortEnum,
  SkillKindEnum
} from '@job-agent/shared';

import type { ISortRequest } from '../../../common/interfaces/sort-request.interface.js';
import type { IEnv } from '../../../config/env.schema.js';
import { VacancyMatchingService } from '../../matching/services/vacancy-matching.service.js';
import { storagePath } from '../../resume/helpers/storage-path.helper.js';
import type { IResumeImportResult } from '../../resume/interfaces/resume-import.interface.js';
import { ResumeImportOrchestrator } from '../../resume/services/resume-import.orchestrator.js';
import { ResumesAPIErrorCodeEnum } from '../enums/resumes-a-p-i-error-code.enum.js';
import type { IResumeFile } from '../interfaces/resume-file.interface.js';
import type { IUploadedFile } from '../interfaces/uploaded-file.interface.js';
import { ResumeListRepository } from '../repositories/resume-list.repository.js';

/**
 * The only file type the upload takes
 *
 * @type {string}
 */
const PDF_EXTENSION = '.pdf';

/**
 * Header of every PDF file
 *
 * @type {string}
 */
const PDF_SIGNATURE = '%PDF-';

/**
 * How far into the file the header may start — PDF readers accept a comment or junk before it within the first 1024
 * bytes
 *
 * @type {number}
 */
const PDF_SIGNATURE_WINDOW = 1024;

/**
 * Codes the import throws for a file it cannot read, with the code the API answers
 *
 * @type {readonly ResumesAPIErrorCodeEnum[]}
 */
const UNREADABLE_FILE_CODES: readonly ResumesAPIErrorCodeEnum[] = [
  ResumesAPIErrorCodeEnum.RESUME_FORMAT_UNSUPPORTED,
  ResumesAPIErrorCodeEnum.RESUME_PDF_NO_TEXT,
  ResumesAPIErrorCodeEnum.RESUME_NOT_RECOGNIZED
];

/**
 * What the web UI reads and writes about the resumes: the versions, the profiles, a new upload — imported by the same
 * code as `cv:import`
 */
@Injectable()
export class ResumesAPIService {
  /**
   * Logger of the service
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(ResumesAPIService.name);

  /**
   * @param {ResumeImportOrchestrator} resumeImportOrchestrator
   * @param {VacancyMatchingService} vacancyMatchingService
   * @param {ResumeListRepository} resumeListRepository
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(
    private readonly resumeImportOrchestrator: ResumeImportOrchestrator,
    private readonly vacancyMatchingService: VacancyMatchingService,
    private readonly resumeListRepository: ResumeListRepository,
    private readonly configService: ConfigService<IEnv, true>
  ) {}

  /**
   * Every version of every profile, in the order asked for
   *
   * @param {ISortRequest<ResumeSortEnum>} request
   *
   * @returns {Promise<IResumeVersion[]>}
   */
  async findVersions(request: ISortRequest<ResumeSortEnum>): Promise<IResumeVersion[]> {
    const rows = await this.resumeListRepository.findVersions(request);

    return rows.map(row => ({
      resume_id: row.resumeId,
      profile: row.profile,
      file_name: row.fileName,
      uploaded_at: row.uploadedAt.toISOString(),
      is_current: row.isCurrent,
      experience_years: row.experienceYears,
      model: row.model,
      has_contacts: row.hasContacts,
      is_viewed: row.isViewed
    }));
  }

  /**
   * The stored file of a version, to be shown in the browser. The path comes from the database, so it is checked to
   * stay inside `STORAGE_DIR`
   *
   * @param {number} resumeId
   *
   * @throws {NotFoundException} `RESUME_FILE_NOT_FOUND` if the version or its file is not there
   *
   * @returns {Promise<IResumeFile>}
   */
  async findFile(resumeId: number): Promise<IResumeFile> {
    const stored = await this.resumeListRepository.findFile(resumeId);
    const path = stored ? storagePath(this.configService.get('STORAGE_DIR', { infer: true }), stored.filePath) : undefined;
    const size = path
      ? await stat(path).then(
          file => (file.isFile() ? file.size : undefined),
          () => undefined
        )
      : undefined;

    if (!stored || !path || size === undefined) {
      this.logger.warn({ message: 'Resume file not found', resume_id: resumeId });

      throw new NotFoundException({
        code: ResumesAPIErrorCodeEnum.RESUME_FILE_NOT_FOUND,
        message: `There is no file of resume ${resumeId}`
      });
    }

    return { fileName: stored.fileName, path, size };
  }

  /**
   * Names of the profiles
   *
   * @returns {Promise<string[]>}
   */
  async findProfiles(): Promise<string[]> {
    return this.resumeListRepository.findProfileNames();
  }

  /**
   * Import an uploaded resume into a profile, as `cv:import` does, and match the vacancies against it again
   *
   * @param {IUploadedFile | undefined} file
   * @param {string} profile
   *
   * @throws {BadRequestException} `RESUME_FILE_INVALID` if there is no file or it is not a PDF
   * @throws {UnprocessableEntityException} `RESUME_FORMAT_UNSUPPORTED`, `RESUME_PDF_NO_TEXT` or `RESUME_NOT_RECOGNIZED` if
   * it cannot be read
   * @throws {BadGatewayException} `RESUME_EXTRACTION_FAILED` if the LLM did not read it
   *
   * @returns {Promise<IResumeUploadAnswer>}
   */
  async upload(file: IUploadedFile | undefined, profile: string): Promise<IResumeUploadAnswer> {
    const content = this.validate(file);
    const result = await this.import(basename(file?.originalname ?? ''), content, profile);
    const matched = await this.vacancyMatchingService.matchProfile(result.profileId);

    return {
      status: result.status,
      profile: result.profileName,
      resume_id: result.resumeId,
      summary: this.summary(result),
      verdicts: matched.verdicts,
      notifiable: matched.notifiableMatchIds.length
    };
  }

  /**
   * The file is there and is a PDF by its name and its header; whatever precedes the header — a comment some tools put
   * there — is cut off, so the parser and the stored file start with the header
   *
   * @param {IUploadedFile | undefined} file
   *
   * @throws {BadRequestException} `RESUME_FILE_INVALID` if not
   *
   * @returns {Buffer} The content from the PDF header on
   */
  private validate(file: IUploadedFile | undefined): Buffer {
    const header =
      file !== undefined && file.size > 0 && file.originalname.toLowerCase().endsWith(PDF_EXTENSION)
        ? file.buffer.subarray(0, PDF_SIGNATURE_WINDOW + PDF_SIGNATURE.length).indexOf(PDF_SIGNATURE, 0, 'latin1')
        : -1;

    if (!file || header < 0) {
      throw new BadRequestException({ code: ResumesAPIErrorCodeEnum.RESUME_FILE_INVALID, message: 'A PDF file is required' });
    }

    return header === 0 ? file.buffer : file.buffer.subarray(header);
  }

  /**
   * Run the import, its failures turned into answers with a code
   *
   * @param {string} fileName
   * @param {Buffer} content
   * @param {string} profileName
   *
   * @throws {UnprocessableEntityException} `RESUME_FORMAT_UNSUPPORTED`, `RESUME_PDF_NO_TEXT` or `RESUME_NOT_RECOGNIZED`
   * @throws {BadGatewayException} `RESUME_EXTRACTION_FAILED` for any other failure
   *
   * @returns {Promise<IResumeImportResult>}
   */
  private async import(fileName: string, content: Buffer, profileName: string): Promise<IResumeImportResult> {
    try {
      return await this.resumeImportOrchestrator.importContent({ fileName, content, profileName });
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      const message = error instanceof Error ? error.message : String(error);
      const code = UNREADABLE_FILE_CODES.find(unreadable => message.startsWith(unreadable));

      if (code) {
        this.logger.warn({ message: 'Uploaded resume not read', code });

        throw new UnprocessableEntityException({ code, message: 'The resume cannot be read' }, { cause: error });
      }

      this.logger.error(`Uploaded resume not imported: ${message}`, error instanceof Error ? error.stack : undefined);

      throw new BadGatewayException(
        { code: ResumesAPIErrorCodeEnum.RESUME_EXTRACTION_FAILED, message: 'The resume was not read' },
        { cause: error }
      );
    }
  }

  /**
   * What the LLM read from a new version, the skills the owner hid left out
   *
   * @param {IResumeImportResult} result
   *
   * @returns {IResumeUploadSummary | null}
   */
  private summary(result: IResumeImportResult): IResumeUploadSummary | null {
    if (!result.extracted) {
      return null;
    }

    const hidden = new Set(result.hiddenSkillKeys);
    const visible = result.extracted.skills.filter(skill => !hidden.has(skill.key));

    return {
      experience_years: result.extracted.experienceYears,
      skills: Object.values(SkillKindEnum)
        .map(kind => ({ kind, count: visible.filter(skill => skill.kind === kind).length }))
        .filter(skill => skill.count > 0),
      languages: result.extracted.languages.map(language => ({ code: language.code, level: language.level }))
    };
  }
}
