import { Injectable, Logger } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';

import { JobMailKindEnum, JobMailMessageStatusEnum } from '@job-agent/shared';

import { ApplicationService } from '../../applications/services/application.service.js';
import { toJobError } from '../../queues/helpers/job-error.helper.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { senderDomain } from '../helpers/job-mail-address.helper.js';
import { mailReplyEvent, mailReplyOutcome, mailReplyStatus } from '../helpers/mail-reply-status.helper.js';
import type { IJobMailHeaders } from '../interfaces/job-mail-message.interface.js';
import type { IJobMailbox } from '../interfaces/job-mail-provider.interface.js';
import type { IMailReplyOutcome, IMailReplyPreview, IMailReplyRequest } from '../interfaces/mail-reply-outcome.interface.js';
import { JobMailMessageRepository } from '../repositories/job-mail-message.repository.js';
import { MailReplyDecisionService } from './mail-reply-decision.service.js';
import { MailReplyService } from './mail-reply.service.js';

/**
 * Reads a reply about an application: the LLM says what the body tells, code finds the application among those opened
 * before the e-mail or within a day after it, write the status the reply names into its history — a reply that is news
 * shows the application as not opened again — and tells the owner. A reply with no single application found is left in
 * the inbox, unread, for the owner to tie in the web; one about a new position, or naming neither a company nor a
 * position, is set aside. Of the e-mail only what the LLM read from it is kept — the kind, the company, the position,
 * one sentence and the day it sets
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
   * @param {MailReplyDecisionService} mailReplyDecisionService
   * @param {ApplicationService} applicationService
   * @param {PipelineEventsService} pipelineEventsService
   * @param {JobMailMessageRepository} jobMailMessageRepository
   */
  constructor(
    private readonly mailReplyService: MailReplyService,
    private readonly mailReplyDecisionService: MailReplyDecisionService,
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

      this.logger.warn({ message: 'Mail reply failed', provider_id: request.headers.providerId, code });
      await this.jobMailMessageRepository.save({
        ...request.row,
        job_mail_message_kind: JobMailKindEnum.RECRUITER,
        job_mail_message_status: JobMailMessageStatusEnum.FAILED,
        job_mail_message_error: code
      });

      return { processed: false, matched: false, status: null, archive: false };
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
    const match = await this.mailReplyDecisionService.match({
      company: reply.company,
      position: reply.position,
      senderName: headers.senderName,
      senderDomain: senderDomain(headers.senderAddress),
      receivedAt: headers.receivedAt
    });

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
    const mailStatus = mailReplyOutcome(reply, application !== null);
    const jobMailMessageId = await this.jobMailMessageRepository.save({
      ...request.row,
      job_mail_message_kind: JobMailKindEnum.RECRUITER,
      job_mail_message_status: mailStatus,
      job_mail_message_reply_kind: reply.kind,
      job_mail_message_reply_company: reply.company,
      job_mail_message_reply_position: reply.position,
      job_mail_message_reply_summary: reply.summary,
      job_mail_message_reply_event_date: reply.eventDate,
      application_id: application?.applicationId ?? null
    });
    const event = application
      ? mailReplyEvent({
          applicationId: application.applicationId,
          jobMailMessageId,
          kind: reply.kind,
          summary: reply.summary,
          eventDate: reply.eventDate,
          receivedAt: headers.receivedAt
        })
      : null;
    const written = event ? await this.applicationService.addEvent(event) : false;
    const status = written && event ? event.status : null;

    if (!request.replay) {
      await this.pipelineEventsService.mailReplied({
        job_mail_message_id: jobMailMessageId,
        mail_status: mailStatus,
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
      provider_id: headers.providerId,
      kind: reply.kind,
      mail_status: mailStatus,
      application_id: application?.applicationId ?? null,
      fitting: match.fitting.length,
      status
    });

    return {
      processed: true,
      matched: application !== null,
      status,
      archive: mailStatus !== JobMailMessageStatusEnum.UNMATCHED
    };
  }
}
