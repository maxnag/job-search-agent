import { Injectable, Logger } from '@nestjs/common';

import { sameCompany, samePosition } from '../../vacancies/helpers/vacancy-similarity.helper.js';
import { localDay } from '../helpers/local-day.helper.js';
import type { IApplicationEventCreate } from '../interfaces/application-event-create.interface.js';
import type { IApplicationOpenOptions, IApplicationOpened } from '../interfaces/application-open.interface.js';
import type { ISimilarApplicationRow } from '../interfaces/similar-application.interface.js';
import { ApplicationRepository } from '../repositories/application.repository.js';

/**
 * Opens the application of a vacancy when the owner chooses `applied` — from Telegram, the MCP server or the web UI —
 * and writes the statuses of its history: the owner's from the web, the code's from a reply in the mailbox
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
   * Open the application of a vacancy with the status `applied`, sent now or at the moment given. It goes with the
   * current resume of the profile named, or else of the best fitting profile — none when no profile fits. A vacancy
   * that has an application keeps it as it is: one application per vacancy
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
      appliedAt: options.appliedAt,
      today: localDay(options.appliedAt)
    });

    if (opened.created) {
      this.logger.log({
        message: 'Application opened',
        application_id: opened.applicationId,
        vacancy_id: vacancyId,
        channel: options.channel ?? null
      });
    }

    return opened;
  }

  /**
   * The applications to other vacancies of the country of this one that may be the same position: the company and the
   * title of each match by words. Only a warning — the owner decides whether it is the same position; none for a vacancy
   * of no known country. The latest sent first
   *
   * @param {number} vacancyId
   *
   * @returns {Promise<ISimilarApplicationRow[]>}
   */
  async findSimilar(vacancyId: number): Promise<ISimilarApplicationRow[]> {
    const target = await this.applicationRepository.findTarget(vacancyId);

    if (!target?.country) {
      return [];
    }

    const applications = await this.applicationRepository.findInCountry(target.country, vacancyId);

    return applications.filter(
      application => sameCompany(application.company, target.company) && samePosition(application.title, target.title)
    );
  }

  /**
   * Mark in the history of their applications that these vacancies closed — today, once per application; the status
   * of an application stays as it is
   *
   * @param {readonly number[]} vacancyIds
   *
   * @returns {Promise<void>}
   */
  async recordVacanciesClosed(vacancyIds: readonly number[]): Promise<void> {
    const applicationIds = await this.applicationRepository.createVacancyClosedEvents(vacancyIds, localDay());

    if (applicationIds.length > 0) {
      this.logger.log({ message: 'Closed vacancies marked in applications', application_ids: applicationIds });
    }
  }

  /**
   * Add a status to the history of an application — the one way the web and the mail write it
   *
   * @param {IApplicationEventCreate} event
   *
   * @returns {Promise<boolean>} false when there is no such application
   */
  async addEvent(event: IApplicationEventCreate): Promise<boolean> {
    const added = await this.applicationRepository.createEvent(event);

    if (added) {
      this.logger.log({ message: 'Application status', application_id: event.applicationId, status: event.status, source: event.source });
    }

    return added;
  }

  /**
   * Take out of the history of its application the status an e-mail wrote; the application takes the latest status of
   * what is left
   *
   * @param {number} jobMailMessageId
   *
   * @returns {Promise<number | undefined>} The application of the event, undefined when the e-mail wrote none
   */
  async removeMailEvent(jobMailMessageId: number): Promise<number | undefined> {
    const applicationId = await this.applicationRepository.deleteMailEvent(jobMailMessageId);

    if (applicationId !== undefined) {
      this.logger.log({
        message: 'Application status from mail taken out',
        application_id: applicationId,
        job_mail_message_id: jobMailMessageId
      });
    }

    return applicationId;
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
