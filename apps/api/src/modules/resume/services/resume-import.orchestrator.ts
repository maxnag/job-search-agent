import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

import { Injectable, Logger } from '@nestjs/common';

import { ResumeImportStatusEnum } from '@job-agent/shared';

import { readResumeContacts } from '../helpers/resume-contacts.helper.js';
import {
  type IResumeContentImportRequest,
  type IResumeImportRequest,
  type IResumeImportResult
} from '../interfaces/resume-import.interface.js';
import type { ResumeRowType } from '../interfaces/resume-row.interface.js';
import { ProfileRepository } from '../repositories/profile.repository.js';
import { ResumeRepository } from '../repositories/resume.repository.js';
import { ResumeExtractionService } from './resume-extraction.service.js';
import { ResumeParserRegistry } from './resume-parser.registry.js';
import { ResumeStorageService } from './resume-storage.service.js';

/**
 * Imports a resume file into a profile: the newest version becomes the source of truth
 */
@Injectable()
export class ResumeImportOrchestrator {
  /**
   * Logger of the service
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(ResumeImportOrchestrator.name);

  /**
   * @param {ResumeExtractionService} resumeExtractionService
   * @param {ResumeStorageService} resumeStorageService
   * @param {ResumeParserRegistry} resumeParserRegistry
   * @param {ProfileRepository} profileRepository
   * @param {ResumeRepository} resumeRepository
   */
  constructor(
    private readonly resumeExtractionService: ResumeExtractionService,
    private readonly resumeStorageService: ResumeStorageService,
    private readonly resumeParserRegistry: ResumeParserRegistry,
    private readonly profileRepository: ProfileRepository,
    private readonly resumeRepository: ResumeRepository
  ) {}

  /**
   * Import a resume file from the disk — the command `cv:import`
   *
   * @param {IResumeImportRequest} request
   *
   * @throws {Error} `RESUME_FORMAT_UNSUPPORTED` if no parser reads the file
   * @throws {Error} `RESUME_PDF_NO_TEXT` if the PDF is a scan
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` if the extraction does not match the schema
   *
   * @returns {Promise<IResumeImportResult>}
   */
  async processImport(request: IResumeImportRequest): Promise<IResumeImportResult> {
    const fileName = basename(request.filePath);

    this.resumeParserRegistry.findOne(fileName);

    return this.importContent({ fileName, content: await readFile(request.filePath), profileName: request.profileName });
  }

  /**
   * Import the content of a resume file — a file read from the disk or uploaded through the web UI: the same file
   * again changes nothing, a file seen before becomes current again, a new file is parsed, extracted by the LLM and
   * stored as the current version
   *
   * @param {IResumeContentImportRequest} request
   *
   * @throws {Error} `RESUME_FORMAT_UNSUPPORTED` if no parser reads the file
   * @throws {Error} `RESUME_PDF_NO_TEXT` if the PDF is a scan
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` if the extraction does not match the schema
   * @throws {Error} `RESUME_NOT_RECOGNIZED` if the document is not a resume — nothing is stored
   *
   * @returns {Promise<IResumeImportResult>}
   */
  async importContent(request: IResumeContentImportRequest): Promise<IResumeImportResult> {
    const { fileName, content } = request;
    const parser = this.resumeParserRegistry.findOne(fileName);
    const fileHash = createHash('sha256').update(content).digest('hex');
    const profile = await this.profileRepository.findOne(request.profileName);
    const known = profile ? await this.resumeRepository.findByHash(profile.profile_id, fileHash) : undefined;

    if (profile && known) {
      await this.restoreFile(known, content, extname(fileName).toLowerCase());
      await this.restoreContacts(known);

      return this.reuseVersion(profile.profile_id, request.profileName, known.resume_id, known.resume_is_current);
    }

    const text = await parser.parse(content);
    const extracted = await this.resumeExtractionService.extract(text);
    const { profile_id: profileId } = await this.profileRepository.findOrCreate(request.profileName);
    const filePath = await this.resumeStorageService.save(content, profileId, fileHash, extname(fileName).toLowerCase());
    const { resumeId, hiddenSkillKeys } = await this.resumeRepository.createCurrent({
      profileId,
      fileName,
      fileHash,
      filePath,
      text,
      extracted
    });
    const result = {
      status: ResumeImportStatusEnum.CREATED,
      profileName: request.profileName,
      profileId,
      resumeId,
      extracted,
      hiddenSkillKeys
    };

    this.logger.log({
      message: 'Resume imported',
      profile_id: result.profileId,
      resume_id: result.resumeId,
      skills: extracted.skills.length,
      languages: extracted.languages.length
    });

    return result;
  }

  /**
   * Write the file of a known version again when the disk lost it — a database moved to another machine, a cleaned
   * storage — so the version can be shown again
   *
   * @param {ResumeRowType} known
   * @param {Buffer} content
   * @param {string} extension
   *
   * @returns {Promise<void>}
   */
  private async restoreFile(known: ResumeRowType, content: Buffer, extension: string): Promise<void> {
    if (known.resume_file_path && (await this.resumeStorageService.has(known.resume_file_path))) {
      return;
    }

    const filePath = await this.resumeStorageService.save(content, known.profile_id, known.resume_file_hash, extension);

    if (filePath !== known.resume_file_path) {
      await this.resumeRepository.setFilePath(known.resume_id, filePath);
    }

    this.logger.log({ message: 'Resume file restored', resume_id: known.resume_id });
  }

  /**
   * Add the contacts to a known version read before contacts were kept: e-mail, phone and links from its stored text by
   * code, name and city from the LLM, which reads the text again — only those two fields of its answer are kept. A
   * failed extraction leaves the version without contacts, to be tried at the next upload of the file
   *
   * @param {ResumeRowType} known
   *
   * @returns {Promise<void>}
   */
  private async restoreContacts(known: ResumeRowType): Promise<void> {
    if (readResumeContacts(known.resume_data)) {
      return;
    }

    try {
      const { contacts } = await this.resumeExtractionService.extract(known.resume_text);

      await this.resumeRepository.setContacts(known.resume_id, contacts);
      this.logger.log({ message: 'Resume contacts restored', resume_id: known.resume_id });
    } catch (error) {
      this.logger.warn({
        message: 'Resume contacts not restored',
        resume_id: known.resume_id,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * Answer an import of a file the profile already has — make it current again if it is an older version
   *
   * @param {number} profileId
   * @param {string} profileName
   * @param {number} resumeId
   * @param {boolean} isCurrent
   *
   * @returns {Promise<IResumeImportResult>}
   */
  private async reuseVersion(profileId: number, profileName: string, resumeId: number, isCurrent: boolean): Promise<IResumeImportResult> {
    if (isCurrent) {
      return { status: ResumeImportStatusEnum.UNCHANGED, profileName, profileId, resumeId, hiddenSkillKeys: [] };
    }

    const { hiddenSkillKeys } = await this.resumeRepository.setCurrent(profileId, resumeId);

    this.logger.log({ message: 'Resume version made current again', profile_id: profileId, resume_id: resumeId });

    return { status: ResumeImportStatusEnum.RESTORED, profileName, profileId, resumeId, hiddenSkillKeys };
  }
}
