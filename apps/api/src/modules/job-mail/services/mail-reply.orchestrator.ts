import { Injectable, Logger } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';

import { ApplicationEventSourceEnum, JobMailKindEnum, JobMailMessageStatusEnum } from '@job-agent/shared';

import { localDay } from '../../applications/helpers/local-day.helper.js';
import { ApplicationService } from '../../applications/services/application.service.js';
import { toJobError } from '../../queues/helpers/job-error.helper.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { senderDomain } from '../helpers/job-mail-address.helper.js';
import { matchMailReply } from '../helpers/mail-reply-match.helper.js';
import { mailReplyIsNews, mailReplyNote, mailReplyStatus } from '../helpers/mail-reply-status.helper.js';
import type { IJobMailHeaders } from '../interfaces/job-mail-message.interface.js';
import type { IJobMailbox } from '../interfaces/job-mail-provider.interface.js';
import type { IMailReplyOutcome, IMailReplyPreview, IMailReplyRequest } from '../interfaces/mail-reply-outcome.interface.js';
import { JobMailMessageRepository } from '../repositories/job-mail-message.repository.js';
import { MailReplyService } from './mail-reply.service.js';

/**
 * How long after a reply its application may be recorded: a confirmation comes the moment the form is sent, and the
 * owner presses *Applied* after it
 *
 * @type {number}
 */
const APPLICATION_RECORD_GRACE_MS = 24 * 60 * 60 * 1000;

/**
 * Reads a reply about an application: the LLM says what the body tells, code finds the application among those opened
 * before the e-mail or within a day after it, writes the status the reply names into its history — a reply that is news
 * shows the application as not opened again — and tells the owner. A reply with no
 * application found writes nothing but the message to the owner. Of the e-mail only what it said is kept — the kind,
 * and one sentence in the note of the event
 */
@Injectable()
export class MailReplyOrchestrator {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(MailReplyOrchestrator.name);

  /**
   * @param {MailReplyService} mailReplyService
   * @param {ApplicationService} applicationService
   * @param {PipelineEventsService} pipelineEventsService
   * @param {JobMailMessageRepository} jobMailMessageRepository
   */
  constructor(
    private readonly mailReplyService: MailReplyService,
    private readonly applicationService: ApplicationService,
    private readonly pipelineEventsService: PipelineEventsService,
    private readonly jobMailMessageRepository: JobMailMessageRepository
  ) {}

  /**
   * Read one reply and record it; a permanent failure is recorded as `failed`, a transient one is passed on and the
   * reply is read again on the next attempt
   *
   * @param {IMailReplyRequest} request
   *
   * @throws {Error} A transient LLM, mailbox or database error
   *
   * @returns {Promise<IMailReplyOutcome>}
   */
  async read(request: IMailReplyRequest): Promise<IMailReplyOutcome> {
    try {
      return await this.process(request);
    } catch (error) {
      if (!(toJobError(error) instanceof UnrecoverableError)) {
        throw error;
      }

      const code = (error as Error).message.split(':')[0] ?? 'UNKNOWN';

      this.logger.warn({ message: 'Mail reply failed', providerId: request.headers.providerId, code });
      await this.jobMailMessageRepository.save({
        ...request.row,
        job_mail_message_kind: JobMailKindEnum.RECRUITER,
        job_mail_message_status: JobMailMessageStatusEnum.FAILED,
        job_mail_message_error: code
      });

      return { processed: false, matched: false, status: null };
    }
  }

  /**
   * What a reply would write, for a dry run — nothing is stored or sent
   *
   * @param {IJobMailbox} jobMailbox
   * @param {IJobMailHeaders} headers
   *
   * @throws {Error} An LLM, mailbox or database error
   *
   * @returns {Promise<IMailReplyPreview>}
   */
  async preview(jobMailbox: IJobMailbox, headers: IJobMailHeaders): Promise<IMailReplyPreview> {
    const reply = await this.mailReplyService.read(await jobMailbox.fetchMessage(headers));
    const match = matchMailReply(
      {
        company: reply.company,
        position: reply.position,
        senderName: headers.senderName,
        senderDomain: senderDomain(headers.senderAddress)
      },
      await this.jobMailMessageRepository.findReplyCandidates(new Date(headers.receivedAt.getTime() + APPLICATION_RECORD_GRACE_MS))
    );

    return { reply, match, status: match.application ? mailReplyStatus(reply.kind) : null };
  }

  /**
   * Read the reply, find its application, record the e-mail, write the status and tell the owner
   *
   * @param {IMailReplyRequest} request
   *
   * @returns {Promise<IMailReplyOutcome>}
   */
  private async process(request: IMailReplyRequest): Promise<IMailReplyOutcome> {
    const { headers } = request;
    const { reply, match } = await this.preview(request.jobMailbox, headers);
    const application = match.application;
    const jobMailMessageId = await this.jobMailMessageRepository.save({
      ...request.row,
      job_mail_message_kind: JobMailKindEnum.RECRUITER,
      job_mail_message_status: JobMailMessageStatusEnum.PROCESSED,
      job_mail_message_reply_kind: reply.kind,
      application_id: application?.applicationId ?? null
    });
    const replyStatus = application ? mailReplyStatus(reply.kind) : null;
    const written =
      application && replyStatus
        ? await this.applicationService.addEvent({
            applicationId: application.applicationId,
            status: replyStatus,
            at: localDay(headers.receivedAt),
            note: mailReplyNote(reply.summary, reply.eventDate),
            source: ApplicationEventSourceEnum.MAIL,
            jobMailMessageId,
            unview: mailReplyIsNews(reply.kind)
          })
        : false;
    const status = written ? replyStatus : null;

    if (!request.replay) {
      await this.pipelineEventsService.mailReplied({
        job_mail_message_id: jobMailMessageId,
        kind: reply.kind,
        status,
        company: reply.company ?? headers.senderName ?? (senderDomain(headers.senderAddress) || 'unknown'),
        summary: reply.summary,
        event_date: reply.eventDate,
        vacancy_id: application?.vacancyId ?? null,
        fitting_vacancy_ids: application ? [] : match.fitting.map(candidate => candidate.vacancyId)
      });
    }

    this.logger.log({
      message: 'Mail reply read',
      providerId: headers.providerId,
      kind: reply.kind,
      applicationId: application?.applicationId ?? null,
      fitting: match.fitting.length,
      status
    });

    return { processed: true, matched: application !== null, status };
  }
}
