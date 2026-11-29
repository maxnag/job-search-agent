import { Injectable } from '@nestjs/common';
import { asc, desc, eq, sql } from 'drizzle-orm';

import { profiles, resumes } from '@job-agent/db';

import { DatabaseService } from '../../database/services/database.service.js';
import type { IResumeVersionRow } from '../interfaces/resume-version-row.interface.js';

/**
 * Reads the resume versions and the profiles for the web UI — never the text of a resume
 */
@Injectable()
export class ResumeListRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Every version of every profile, the latest uploaded first
   *
   * @returns {Promise<IResumeVersionRow[]>}
   */
  async findVersions(): Promise<IResumeVersionRow[]> {
    return this.databaseService.db
      .select({
        resumeId: resumes.resume_id,
        profile: profiles.profile_name,
        fileName: resumes.resume_file_name,
        uploadedAt: resumes.dt_create,
        isCurrent: resumes.resume_is_current,
        experienceYears: resumes.resume_experience_years,
        model: resumes.resume_llm_model,
        hasContacts: sql<boolean>`${resumes.resume_data} ? 'contacts'`
      })
      .from(resumes)
      .innerJoin(profiles, eq(profiles.profile_id, resumes.profile_id))
      .orderBy(desc(resumes.dt_create), desc(resumes.resume_id));
  }

  /**
   * Where the file of a version is kept, relative to `STORAGE_DIR`; undefined for an unknown version or one stored
   * without its file
   *
   * @param {number} resumeId
   *
   * @returns {Promise<{ fileName: string, filePath: string } | undefined>}
   */
  async findFile(resumeId: number): Promise<{ fileName: string; filePath: string } | undefined> {
    const [row] = await this.databaseService.db
      .select({ fileName: resumes.resume_file_name, filePath: resumes.resume_file_path })
      .from(resumes)
      .where(eq(resumes.resume_id, resumeId))
      .limit(1);

    return row?.filePath ? { fileName: row.fileName, filePath: row.filePath } : undefined;
  }

  /**
   * Names of the profiles, by name
   *
   * @returns {Promise<string[]>}
   */
  async findProfileNames(): Promise<string[]> {
    const rows = await this.databaseService.db.select({ name: profiles.profile_name }).from(profiles).orderBy(asc(profiles.profile_name));

    return rows.map(row => row.name);
  }
}
