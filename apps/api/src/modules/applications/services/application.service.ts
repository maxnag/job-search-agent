import { Injectable, Logger } from '@nestjs/common';

import { localDay } from '../helpers/local-day.helper.js';
import type { IApplicationOpenOptions, IApplicationOpened } from '../interfaces/application-open.interface.js';
import { ApplicationRepository } from '../repositories/application.repository.js';

/**
 * Opens the application of a vacancy when the owner chooses `applied` — from Telegram, the MCP server or the web UI
 */
@Injectable()
export class ApplicationService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(ApplicationService.name);

  /**
   * @param {ApplicationRepository} applicationRepository
   */
  constructor(private readonly applicationRepository: ApplicationRepository) {}

  /**
   * Open the application of a vacancy with the status `applied`. It goes with the current resume of the profile named,
   * or else of the best fitting profile — none when no profile fits. A vacancy that has an application keeps it as it
   * is: one application per vacancy
   *
   * @param {number} vacancyId
   * @param {IApplicationOpenOptions} [options]
   *
   * @returns {Promise<IApplicationOpened>}
   */
  async open(vacancyId: number, options: IApplicationOpenOptions = {}): Promise<IApplicationOpened> {
    const resumeId = await this.resumeOf(vacancyId, options.profileId);
    const opened = await this.applicationRepository.create({
      vacancyId,
      resumeId,
      channel: options.channel ?? null,
      today: localDay()
    });

    if (opened.created) {
      this.logger.log({ message: 'Application opened', applicationId: opened.applicationId, vacancyId, channel: options.channel ?? null });
    }

    return opened;
  }

  /**
   * The resume version an application goes with: the current one of the profile named, or of the best fitting profile
   *
   * @param {number} vacancyId
   * @param {number} [profileId]
   *
   * @returns {Promise<number | null>}
   */
  private async resumeOf(vacancyId: number, profileId?: number): Promise<number | null> {
    if (profileId !== undefined) {
      return (await this.applicationRepository.findCurrentResumeId(profileId)) ?? null;
    }

    const [best] = await this.applicationRepository.findFittingResumes(vacancyId);

    return best?.resumeId ?? null;
  }
}
