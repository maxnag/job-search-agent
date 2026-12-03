import { createReadStream } from 'node:fs';

import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

import type { IResumeUploadAnswer, IResumeVersion } from '@job-agent/shared';

import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import type { IUploadedFile } from '../interfaces/uploaded-file.interface.js';
import { type ResumeListQueryType, resumeListQuerySchema } from '../schemas/resume-list-query.schema.js';
import { type ResumeUploadBodyType, resumeUploadBodySchema } from '../schemas/resume-upload-body.schema.js';
import { ResumesAPIService } from '../services/resumes-a-p-i.service.js';

/**
 * The resumes for the web UI: the uploaded versions, the profiles, a new upload
 */
@Controller('api/resumes')
export class ResumesController {
  /**
   * @param {ResumesAPIService} resumesAPIService
   */
  constructor(private readonly resumesAPIService: ResumesAPIService) {}

  /**
   * Every version of every profile, the latest uploaded first unless the query asks for another order
   *
   * @param {ResumeListQueryType} query
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for a wrong value of the query
   *
   * @returns {Promise<IResumeVersion[]>}
   */
  @Get()
  async findVersions(@Query(new ZodValidationPipe(resumeListQuerySchema)) query: ResumeListQueryType): Promise<IResumeVersion[]> {
    return this.resumesAPIService.findVersions(query);
  }

  /**
   * Names of the profiles
   *
   * @returns {Promise<string[]>}
   */
  @Get('profiles')
  async findProfiles(): Promise<string[]> {
    return this.resumesAPIService.findProfiles();
  }

  /**
   * The PDF of a version, shown in the browser rather than downloaded
   *
   * @param {number} resumeId
   *
   * @throws {NotFoundException} `RESUME_FILE_NOT_FOUND` if the version or its file is not there
   *
   * @returns {Promise<StreamableFile>}
   */
  @Get(':id/file')
  async findFile(@Param('id', ParseIntPipe) resumeId: number): Promise<StreamableFile> {
    const file = await this.resumesAPIService.findFile(resumeId);

    return new StreamableFile(createReadStream(file.path), {
      type: 'application/pdf',
      length: file.size,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`
    });
  }

  /**
   * Upload a resume into a profile: `multipart/form-data` with `file` and `profile`. The answer comes once the
   * resume is read and the vacancies are matched again
   *
   * @param {IUploadedFile | undefined} file
   * @param {ResumeUploadBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` without a profile, `RESUME_FILE_INVALID` without a PDF
   * @throws {PayloadTooLargeException} If the file is larger than `RESUME_UPLOAD_MAX_BYTES`
   * @throws {UnprocessableEntityException} `RESUME_FORMAT_UNSUPPORTED`, `RESUME_PDF_NO_TEXT` or `RESUME_NOT_RECOGNIZED`
   * @throws {BadGatewayException} `RESUME_EXTRACTION_FAILED` if the LLM did not read it
   *
   * @returns {Promise<IResumeUploadAnswer>}
   */
  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @UploadedFile() file: IUploadedFile | undefined,
    @Body(new ZodValidationPipe(resumeUploadBodySchema)) body: ResumeUploadBodyType
  ): Promise<IResumeUploadAnswer> {
    return this.resumesAPIService.upload(file, body.profile);
  }
}
