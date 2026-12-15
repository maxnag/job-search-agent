import { Injectable, Logger } from '@nestjs/common';
import type { InlineKeyboard } from 'grammy';

import { SourceCandidateStatusEnum, VacancyMatchVerdictEnum, VacancyStageEnum } from '@job-agent/shared';

import { ApplicationService } from '../../applications/services/application.service.js';
import { SourceCandidateRepository } from '../../discovery/repositories/source-candidate.repository.js';
import type { IMailReplaySummaryJob } from '../../vacancies/interfaces/mail-replay-summary-job.interface.js';
import type { IMailReplyJob } from '../../vacancies/interfaces/mail-reply-job.interface.js';
import type { IOutOfFundsJob } from '../../vacancies/interfaces/out-of-funds-job.interface.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { formatMailReplaySummary, formatMailReplyNotice } from '../helpers/mail-reply-notice.helper.js';
import { formatOutOfFundsNotice, outOfFundsKeyboard } from '../helpers/out-of-funds-notice.helper.js';
import { candidateKeyboard, formatSourceCandidateCard } from '../helpers/source-candidate-card.helper.js';
import {
  actionKeyboard,
  formatChangedNotice,
  formatClosedNotice,
  formatJobMailDisabledNotice,
  formatMatchCard,
  formatSourceBlockedNotice,
  formatUnreadCard
} from '../helpers/vacancy-card.helper.js';
import { NotificationRepository } from '../repositories/notification.repository.js';
import { TelegramService } from './telegram.service.js';

/**
 * Turns the pipeline events into messages: a card per new `fit` / `almost` verdict, a card per vacancy whose page is
 * never read (no verdict, the owner decides), a notice when a vacancy the owner
 * heard of closes or changes, a warning when a source is stopped, a card per company board the discovery proposes, a
 * notice per reply about an application.
 * Without Telegram nothing is sent and nothing fails — the cards stay unsent and the sweep queues them once the bot is
 * configured
 */
@Injectable()
export class NotificationService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(NotificationService.name);

  /**
   * @param {TelegramService} telegramService
   * @param {PipelineEventsService} pipelineEventsService
   * @param {ApplicationService} applicationService
   * @param {NotificationRepository} notificationRepository
   * @param {SourceCandidateRepository} sourceCandidateRepository
   */
  constructor(
    private readonly telegramService: TelegramService,
    private readonly pipelineEventsService: PipelineEventsService,
    private readonly applicationService: ApplicationService,
    private readonly notificationRepository: NotificationRepository,
    private readonly sourceCandidateRepository: SourceCandidateRepository
  ) {}

  /**
   * Send the card of a verdict once: one already sent, a `no_fit`, a verdict of an older resume version, of a vacancy
   * no longer open, of one the owner skipped last or applied to is left alone
   *
   * @param {number} vacancyMatchId
   *
   * @throws {Error} `VACANCY_MATCH_NOT_FOUND` if there is no such verdict
   * @throws {GrammyError} If Telegram refuses the message
   *
   * @returns {Promise<boolean>} True when the card was sent
   */
  async sendMatch(vacancyMatchId: number): Promise<boolean> {
    if (!this.telegramService.isConfigured) {
      return false;
    }

    const card = await this.notificationRepository.findMatchCard(vacancyMatchId);

    if (!card) {
      throw new Error(`VACANCY_MATCH_NOT_FOUND: ${vacancyMatchId}`);
    }

    const due =
      card.notifiedAt === null &&
      card.isCurrentResume &&
      card.stage === VacancyStageEnum.EXTRACTED &&
      card.verdict !== VacancyMatchVerdictEnum.NO_FIT &&
      !(await this.notificationRepository.isSkipped(card.vacancyId)) &&
      !(await this.notificationRepository.isApplied(card.vacancyId));

    if (!due) {
      this.logger.debug({ message: 'Card not due', vacancy_match_id: vacancyMatchId });

      return false;
    }

    const similar = await this.applicationService.findSimilar(card.vacancyId);
    const messageId = await this.telegramService.send(formatMatchCard(card, similar), await this.keyboardOf(card.vacancyId));

    await this.notificationRepository.createMessage(card.vacancyId, messageId);
    await this.notificationRepository.markNotified(vacancyMatchId);
    this.logger.log({ message: 'Card sent', vacancy_id: card.vacancyId, vacancy_match_id: vacancyMatchId, verdict: card.verdict });

    return true;
  }

  /**
   * Send the card of a vacancy whose page is never read once: one with a message about it already, one that got a
   * description, left `listed`, skipped last or applied to is left alone
   *
   * @param {number} vacancyId
   *
   * @throws {GrammyError} If Telegram refuses the message
   *
   * @returns {Promise<boolean>} True when the card was sent
   */
  async sendUnread(vacancyId: number): Promise<boolean> {
    if (!this.telegramService.isConfigured) {
      return false;
    }

    const card = await this.notificationRepository.findUnreadCard(vacancyId);

    if (!card || (await this.notificationRepository.isApplied(vacancyId))) {
      this.logger.debug({ message: 'Unread card not due', vacancy_id: vacancyId });

      return false;
    }

    const similar = await this.applicationService.findSimilar(vacancyId);
    const messageId = await this.telegramService.send(formatUnreadCard(card, similar), await this.keyboardOf(vacancyId));

    await this.notificationRepository.createMessage(vacancyId, messageId);
    this.logger.log({ message: 'Unread card sent', vacancy_id: vacancyId });

    return true;
  }

  /**
   * Tell the owner a vacancy closed, with what they already did about it — nothing for one they skipped last
   *
   * @param {number} vacancyId
   *
   * @throws {GrammyError} If Telegram refuses the message
   *
   * @returns {Promise<boolean>} True when the message was sent
   */
  async sendClosed(vacancyId: number): Promise<boolean> {
    if (!this.telegramService.isConfigured) {
      return false;
    }

    const [vacancy, previous, skipped] = await Promise.all([
      this.notificationRepository.findVacancyNotice(vacancyId),
      this.notificationRepository.findPrevious(vacancyId),
      this.notificationRepository.isSkipped(vacancyId)
    ]);

    if (!vacancy || skipped) {
      this.logger.debug({ message: 'Closed notice not due', vacancy_id: vacancyId });

      return false;
    }

    await this.telegramService.send(formatClosedNotice(vacancy, previous));
    this.logger.log({ message: 'Closed notice sent', vacancy_id: vacancyId });

    return true;
  }

  /**
   * Tell the owner a vacancy changed, with its verdict now and the buttons — nothing for one they skipped last
   *
   * @param {number} vacancyId
   *
   * @throws {GrammyError} If Telegram refuses the message
   *
   * @returns {Promise<boolean>} True when the message was sent
   */
  async sendChanged(vacancyId: number): Promise<boolean> {
    if (!this.telegramService.isConfigured) {
      return false;
    }

    const [vacancy, skipped] = await Promise.all([
      this.notificationRepository.findVacancyNotice(vacancyId),
      this.notificationRepository.isSkipped(vacancyId)
    ]);

    if (!vacancy || skipped) {
      this.logger.debug({ message: 'Changed notice not due', vacancy_id: vacancyId });

      return false;
    }

    const messageId = await this.telegramService.send(formatChangedNotice(vacancy), await this.keyboardOf(vacancyId));

    await this.notificationRepository.createMessage(vacancyId, messageId);
    this.logger.log({ message: 'Changed notice sent', vacancy_id: vacancyId });

    return true;
  }

  /**
   * Warn the owner the crawler stopped a source
   *
   * @param {number} sourceId
   *
   * @throws {GrammyError} If Telegram refuses the message
   *
   * @returns {Promise<boolean>} True when the message was sent
   */
  async sendSourceBlocked(sourceId: number): Promise<boolean> {
    if (!this.telegramService.isConfigured) {
      return false;
    }

    const source = await this.notificationRepository.findSourceNotice(sourceId);

    if (!source) {
      return false;
    }

    await this.telegramService.send(formatSourceBlockedNotice(source));
    this.logger.log({ message: 'Source stopped notice sent', source_id: sourceId });

    return true;
  }

  /**
   * Warn the owner the job mail reading is off: the mailbox refused the account or its app password
   *
   * @throws {GrammyError} If Telegram refuses the message
   *
   * @returns {Promise<boolean>} True when the message was sent
   */
  async sendJobMailDisabled(): Promise<boolean> {
    if (!this.telegramService.isConfigured) {
      return false;
    }

    await this.telegramService.send(formatJobMailDisabledNotice());
    this.logger.log({ message: 'Job mail off notice sent' });

    return true;
  }

  /**
   * Tell the owner a paid API is out of funds, with the button that resumes the work after topping up
   *
   * @param {IOutOfFundsJob} notice
   *
   * @throws {GrammyError} If Telegram refuses the message
   *
   * @returns {Promise<boolean>} True when the message was sent
   */
  async sendOutOfFunds(notice: IOutOfFundsJob): Promise<boolean> {
    if (!this.telegramService.isConfigured) {
      return false;
    }

    const { provider, reason, since } = notice;

    await this.telegramService.send(formatOutOfFundsNotice({ provider, reason, since }), outOfFundsKeyboard(provider));
    this.logger.log({ message: 'Out of funds notice sent', provider, reason });

    return true;
  }

  /**
   * Tell the owner what a reply about an application said, without buttons
   *
   * @param {IMailReplyJob} reply
   *
   * @throws {GrammyError} If Telegram refuses the message
   *
   * @returns {Promise<boolean>} True when the message was sent
   */
  async sendMailReply(reply: IMailReplyJob): Promise<boolean> {
    if (!this.telegramService.isConfigured) {
      return false;
    }

    const [vacancy, ...fitting] = await Promise.all(
      [reply.vacancy_id, ...reply.fitting_vacancy_ids].map(async vacancyId =>
        vacancyId === null ? undefined : this.notificationRepository.findVacancyNotice(vacancyId)
      )
    );

    await this.telegramService.send(
      formatMailReplyNotice(
        reply,
        vacancy,
        fitting.filter(notice => notice !== undefined)
      )
    );
    this.logger.log({ message: 'Mail reply notice sent', job_mail_message_id: reply.job_mail_message_id, kind: reply.kind });

    return true;
  }

  /**
   * Tell the owner what reading the mailbox again found
   *
   * @param {IMailReplaySummaryJob} summary
   *
   * @throws {GrammyError} If Telegram refuses the message
   *
   * @returns {Promise<boolean>} True when the message was sent
   */
  async sendMailReplaySummary(summary: IMailReplaySummaryJob): Promise<boolean> {
    if (!this.telegramService.isConfigured) {
      return false;
    }

    await this.telegramService.send(formatMailReplaySummary(summary));
    this.logger.log({ message: 'Mail replay summary sent', ...summary });

    return true;
  }

  /**
   * Offer the owner a company board the discovery found; a candidate decided meanwhile is left alone
   *
   * @param {number} sourceCandidateId
   *
   * @throws {GrammyError} If Telegram refuses the message
   *
   * @returns {Promise<boolean>} True when the card was sent
   */
  async sendSourceCandidate(sourceCandidateId: number): Promise<boolean> {
    if (!this.telegramService.isConfigured) {
      return false;
    }

    const candidate = await this.sourceCandidateRepository.findOne(sourceCandidateId);

    if (candidate?.source_candidate_status !== SourceCandidateStatusEnum.PROPOSED) {
      return false;
    }

    await this.telegramService.send(formatSourceCandidateCard(candidate), candidateKeyboard(candidate.source_candidate_id));
    this.logger.log({ message: 'Source candidate card sent', source_candidate_id: candidate.source_candidate_id });

    return true;
  }

  /**
   * Queue the cards not sent yet — verdicts stored by a command or before the bot was configured, vacancies with no
   * description waiting for their card — and show the
   * choices not shown yet under the messages of their vacancies: a choice made through the MCP server, or a sync
   * Telegram refused
   *
   * @throws {GrammyError} If Telegram refuses an edit for a reason other than a message it no longer has
   *
   * @returns {Promise<number>} The number of cards queued
   */
  async queuePending(): Promise<number> {
    if (!this.telegramService.isConfigured) {
      return 0;
    }

    const pending = await this.notificationRepository.findPendingMatchIds();
    const unread = await this.notificationRepository.findPendingUnreadIds();

    await this.pipelineEventsService.vacanciesMatched(pending);
    await Promise.all(unread.map(async vacancyId => this.pipelineEventsService.vacancyUnread(vacancyId)));

    if (pending.length + unread.length > 0) {
      this.logger.log({ message: 'Pending cards queued', cards: pending.length, unread: unread.length });
    }

    await this.syncActions();

    return pending.length + unread.length;
  }

  /**
   * Show the latest choice about each vacancy with a choice not shown yet under every Telegram message of the
   * vacancy; a message the chat no longer has is forgotten. Without Telegram nothing is synced and the choices wait
   *
   * @param {number} [vacancyId] Only this vacancy
   *
   * @throws {GrammyError} If Telegram refuses an edit for a reason other than a message it no longer has
   *
   * @returns {Promise<number>} The number of vacancies synced
   */
  async syncActions(vacancyId?: number): Promise<number> {
    if (!this.telegramService.isConfigured) {
      return 0;
    }

    const actions = await this.notificationRepository.findUnsyncedActions(vacancyId);

    for (const action of actions) {
      const messageIds = await this.notificationRepository.findMessageIds(action.vacancyId);

      for (const messageId of messageIds) {
        const shown = await this.telegramService.editKeyboard(messageId, actionKeyboard(action.vacancyId, action.kind));

        if (!shown) {
          await this.notificationRepository.deleteMessage(action.vacancyId, messageId);
          this.logger.debug({ message: 'Vacancy message gone', vacancy_id: action.vacancyId, message_id: messageId });
        }
      }

      await this.notificationRepository.markActionsSynced(action.vacancyId, action.vacancyActionId);
      this.logger.debug({ message: 'Vacancy action synced', vacancy_id: action.vacancyId, kind: action.kind, messages: messageIds.length });
    }

    if (actions.length > 0) {
      this.logger.log({ message: 'Vacancy actions synced', vacancies: actions.length });
    }

    return actions.length;
  }

  /**
   * The buttons of a vacancy with its latest choice ticked — a message sent after the choice shows it too
   *
   * @param {number} vacancyId
   *
   * @returns {Promise<InlineKeyboard>}
   */
  private async keyboardOf(vacancyId: number): Promise<InlineKeyboard> {
    const { choice } = await this.notificationRepository.findPrevious(vacancyId);

    return actionKeyboard(vacancyId, choice);
  }
}
