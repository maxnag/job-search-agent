import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { resumes, sources, vacancies } from '@job-agent/db';

import { DatabaseService } from '../../database/services/database.service.js';
import type { IApplyFormResume } from '../interfaces/apply-form-resume.interface.js';
import type { IApplyFormVacancy } from '../interfaces/apply-form-target.interface.js';

/**
 * Reads what filling in an application form needs: where the form of a vacancy is and the resume to fill it from
 */
@Injectable()
export class ApplyFormRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * The links of a vacancy and the board of its source
   *
   * @param {number} vacancyId
   *
   * @returns {Promise<IApplyFormVacancy | undefined>}
   */
  async findVacancy(vacancyId: number): Promise<IApplyFormVacancy | undefined> {
    const [row] = await this.databaseService.db
      .select({
        url: vacancies.vacancy_url,
        textURL: vacancies.vacancy_text_url,
        externalId: vacancies.vacancy_external_id,
        sourceURL: sources.source_url,
        sourceMode: sources.source_fetch_mode
      })
      .from(vacancies)
      .innerJoin(sources, eq(sources.source_id, vacancies.source_id))
      .where(eq(vacancies.vacancy_id, vacancyId))
      .limit(1);

    return row;
  }

  /**
   * The current resume version of a profile
   *
   * @param {number} profileId
   *
   * @returns {Promise<IApplyFormResume | undefined>}
   */
  async findCurrentResume(profileId: number): Promise<IApplyFormResume | undefined> {
    const [row] = await this.databaseService.db
      .select({
        resumeId: resumes.resume_id,
        fileName: resumes.resume_file_name,
        filePath: resumes.resume_file_path,
        data: resumes.resume_data
      })
      .from(resumes)
      .where(and(eq(resumes.profile_id, profileId), sql`${resumes.resume_is_current}`))
      .limit(1);

    return row;
  }
}
