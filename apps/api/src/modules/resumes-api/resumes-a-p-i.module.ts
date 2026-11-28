import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';

import type { IEnv } from '../../config/env.schema.js';
import { MatchingModule } from '../matching/matching.module.js';
import { ResumeModule } from '../resume/resume.module.js';
import { ResumesController } from './controllers/resumes.controller.js';
import { ResumeListRepository } from './repositories/resume-list.repository.js';
import { ResumesAPIService } from './services/resumes-a-p-i.service.js';

/**
 * REST API of the web UI under `/api/resumes`: an upload is imported by the same code as `cv:import`. The file stays
 * in memory up to `RESUME_UPLOAD_MAX_BYTES` and is written only where the import keeps resumes
 */
@Module({
  imports: [
    ResumeModule,
    MatchingModule,
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<IEnv, true>) => ({
        limits: { fileSize: configService.get('RESUME_UPLOAD_MAX_BYTES', { infer: true }), files: 1 }
      })
    })
  ],
  controllers: [ResumesController],
  providers: [ResumeListRepository, ResumesAPIService]
})
export class ResumesAPIModule {}
