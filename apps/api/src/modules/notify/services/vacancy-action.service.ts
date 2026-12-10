import { Injectable, Logger } from '@nestjs/common';

import { VacancyActionKindEnum } from '@job-agent/shared';

import { ApplicationService } from '../../applications/services/application.service.js';
import type { IVacancyActionOptions } from '../interfaces/vacancy-action-options.interface.js';
import { NotificationRepository } from '../repositories/notification.repository.js';

/**
 * Stores the choices the owner makes — the buttons under the cards, the web UI and the MCP tool; the filters are tuned
 * by them. The choice `applied` opens the application of the vacancy. Showing a choice under the Telegram messages of
 * the vacancy is the job of the caller that has the queues
 */
@Injectable()
export class VacancyActionService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(VacancyActionService.name);

  /**
   * @param {ApplicationService} applicationService
   * @param {NotificationRepository} notificationRepository
   */
  constructor(
    private readonly applicationService: ApplicationService,
    private readonly notificationRepository: NotificationRepository
  ) {}

  /**
   * Store a choice: a press under a card carries its Telegram message, which is remembered as one that shows the
   * buttons of the vacancy; a choice made in the web UI or through the MCP server has none. A repeat of the latest
   * choice about the vacancy, from any channel, is not stored again. `applied` opens the application of the vacancy —
   * a repeat too, which leaves an application already open as it is
   *
   * @param {number} vacancyId
   * @param {VacancyActionKindEnum} kind
   * @param {IVacancyActionOptions} [options]
   *
   * @returns {Promise<boolean>} false when the latest choice was already this one
   */
  async record(vacancyId: number, kind: VacancyActionKindEnum, options: IVacancyActionOptions = {}): Promise<boolean> {
    const { messageId, channel, profileId } = options;

    if (messageId !== undefined) {
      await this.notificationRepository.createMessage(vacancyId, messageId);
    }

    const recorded = await this.notificationRepository.createAction(vacancyId, kind, messageId);

    if (kind === VacancyActionKindEnum.APPLIED) {
      await this.applicationService.open(vacancyId, { channel, profileId });
    }

    if (!recorded) {
      this.logger.debug({ message: 'Vacancy action repeated', vacancy_id: vacancyId, kind });

      return false;
    }

    this.logger.log({ message: 'Vacancy action', vacancy_id: vacancyId, kind });

    return true;
  }
}
