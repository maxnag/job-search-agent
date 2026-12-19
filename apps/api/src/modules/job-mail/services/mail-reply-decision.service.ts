import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { type ApplicationStatusEnum, JobMailMessageStatusEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { ApplicationRepository } from '../../applications/repositories/application.repository.js';
import { ApplicationService } from '../../applications/services/application.service.js';
import { QueueAddLimitService } from '../../redis/services/queue-add-limit.service.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { APPLICATION_RECORD_GRACE_MS } from '../constants/mail-reply.constants.js';
import { MailReplyDecisionResultEnum } from '../enums/mail-reply-decision-result.enum.js';
import { senderDomain } from '../helpers/job-mail-address.helper.js';
import { isCompanySender, isSharedDomain, matchMailReply, registrableDomain } from '../helpers/mail-reply-match.helper.js';
import { mailReplyEvent } from '../helpers/mail-reply-status.helper.js';
import type { IJobMailHeaders } from '../interfaces/job-mail-message.interface.js';
import type { IMailReplyMatchInput, IUnmatchedMailReplies, IUnmatchedMailReply } from '../interfaces/mail-reply-decision.interface.js';
import type { IMailReplyCandidate, IMailReplyMatch } from '../interfaces/mail-reply-match.interface.js';
import type { IMailReplyRow } from '../interfaces/mail-reply-row.interface.js';
import { JobMailMessageRepository } from '../repositories/job-mail-message.repository.js';
import { ManualVacancyService } from './manual-vacancy.service.js';

/**
 * Key of an application and a registered domain a reply tied to it came from
 *
 * @param {number} applicationId
 * @param {string} domain
 *
 * @returns {string}
 */
function repliedKey(applicationId: number, domain: string): string {
  return `${applicationId}|${domain}`;
}

/**
 * Ties a reply about an application to its application: by code — when the reply is read, and again on every reading
 * of the mailbox for the replies left in the inbox — or by the owner in the web, by the vacancy id or by the link of a
 * vacancy the system may not know yet; the owner may also set a reply aside or untie one. A tie by the owner teaches
 * the company of the sender domain; a reply decided after it was left in the inbox is archived by the next reading of
 * the mailbox
 */
@Injectable()
export class MailReplyDecisionService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(MailReplyDecisionService.name);

  /**
   * @param {ApplicationService} applicationService
   * @param {PipelineEventsService} pipelineEventsService
   * @param {ManualVacancyService} manualVacancyService
   * @param {ApplicationRepository} applicationRepository
   * @param {JobMailMessageRepository} jobMailMessageRepository
   * @param {ConfigService<IEnv, true>} configService
   * @param {QueueAddLimitService} queueAddLimit
   */
  constructor(
    private readonly applicationService: ApplicationService,
    private readonly pipelineEventsService: PipelineEventsService,
    private readonly manualVacancyService: ManualVacancyService,
    private readonly applicationRepository: ApplicationRepository,
    private readonly jobMailMessageRepository: JobMailMessageRepository,
    private readonly configService: ConfigService<IEnv, true>,
    private readonly queueAddLimit: QueueAddLimitService
  ) {}

  /**
   * The application a reply is about, among those opened before the e-mail or within a day after it
   *
   * @param {IMailReplyMatchInput} input
   *
   * @returns {Promise<IMailReplyMatch>}
   */
  async match(input: IMailReplyMatchInput): Promise<IMailReplyMatch> {
    return this.matchAmong(input, await this.jobMailMessageRepository.findReplyCandidates(this.openedBy(input.receivedAt)));
  }

  /**
   * Number of the replies tied to no single application
   *
   * @returns {Promise<number>}
   */
  async countUnmatched(): Promise<number> {
    return this.jobMailMessageRepository.countUnmatched();
  }

  /**
   * The replies tied to no single application, the latest first, each with the applications that fit it
   *
   * @returns {Promise<IUnmatchedMailReplies>}
   */
  async findUnmatched(): Promise<IUnmatchedMailReplies> {
    const { total, replies } = await this.jobMailMessageRepository.findUnmatched();
    const candidates = await this.storedCandidates(replies);
    const matched: IUnmatchedMailReply[] = await Promise.all(
      replies.map(async reply => ({ reply, fitting: (await this.matchStored(reply, candidates)).fitting }))
    );

    return { total, replies: matched };
  }

  /**
   * Tie a reply to the application of a vacancy, as the owner chose: the status it names goes into the history, the
   * sender domain learns the company, the next reading of the mailbox archives the e-mail
   *
   * @param {number} jobMailMessageId
   * @param {number} vacancyId
   *
   * @returns {Promise<MailReplyDecisionResultEnum>}
   */
  async bind(jobMailMessageId: number, vacancyId: number): Promise<MailReplyDecisionResultEnum> {
    const reply = await this.jobMailMessageRepository.findReply(jobMailMessageId);

    if (!reply) {
      return MailReplyDecisionResultEnum.NOT_FOUND;
    }

    if (reply.status !== JobMailMessageStatusEnum.UNMATCHED) {
      return MailReplyDecisionResultEnum.DECIDED;
    }

    const application = await this.applicationRepository.findByVacancy(vacancyId);

    if (!application) {
      return MailReplyDecisionResultEnum.NOT_APPLIED;
    }

    await this.tie(reply, application.applicationId, true);

    const domain = registrableDomain(reply.senderDomain);

    if (!isSharedDomain(domain)) {
      await this.jobMailMessageRepository.learnCompany(domain, application.companyKey);
    }

    this.logger.log({
      message: 'Mail reply tied by the owner',
      job_mail_message_id: jobMailMessageId,
      application_id: application.applicationId
    });

    return MailReplyDecisionResultEnum.DONE;
  }

  /**
   * Tie a reply to the application of the vacancy at a link, as the owner chose: the vacancy is found by the link or
   * added with the company and the position the e-mail names, its application is opened on the day the e-mail came
   * unless it has one, and the reply is tied as by its id. A vacancy added now is queued for extraction, the owner's
   * choice reads it even when its source is switched off
   *
   * @param {number} jobMailMessageId
   * @param {string} url
   *
   * @returns {Promise<MailReplyDecisionResultEnum>}
   */
  async bindByURL(jobMailMessageId: number, url: string): Promise<MailReplyDecisionResultEnum> {
    const reply = await this.jobMailMessageRepository.findReply(jobMailMessageId);

    if (!reply) {
      return MailReplyDecisionResultEnum.NOT_FOUND;
    }

    if (reply.status !== JobMailMessageStatusEnum.UNMATCHED) {
      return MailReplyDecisionResultEnum.DECIDED;
    }

    const vacancy = await this.manualVacancyService.findOrCreate({
      url,
      title: reply.position ?? url,
      company: reply.company ?? reply.senderDomain
    });

    await this.applicationService.open(vacancy.vacancyId, { appliedAt: reply.receivedAt });

    if (vacancy.created) {
      await this.queueAddLimit.run(async () => this.pipelineEventsService.queueExtraction([vacancy.vacancyId], { force: true }), {
        vacancy_id: vacancy.vacancyId
      });
    }

    return this.bind(jobMailMessageId, vacancy.vacancyId);
  }

  /**
   * Set a reply aside as about no application; the next reading of the mailbox archives the e-mail
   *
   * @param {number} jobMailMessageId
   *
   * @returns {Promise<MailReplyDecisionResultEnum>}
   */
  async dismiss(jobMailMessageId: number): Promise<MailReplyDecisionResultEnum> {
    const reply = await this.jobMailMessageRepository.findReply(jobMailMessageId);

    if (!reply) {
      return MailReplyDecisionResultEnum.NOT_FOUND;
    }

    if (reply.status !== JobMailMessageStatusEnum.UNMATCHED) {
      return MailReplyDecisionResultEnum.DECIDED;
    }

    await this.jobMailMessageRepository.decide(jobMailMessageId, {
      status: JobMailMessageStatusEnum.DISMISSED,
      applicationId: null,
      byOwner: true,
      archiveDue: true
    });
    this.logger.log({ message: 'Mail reply set aside by the owner', job_mail_message_id: jobMailMessageId });

    return MailReplyDecisionResultEnum.DONE;
  }

  /**
   * Untie a reply from its application: its status leaves the history, the application takes the latest status of what
   * is left, the sender domain forgets the company, and the reply waits for the owner again — code no longer ties it
   *
   * @param {number} jobMailMessageId
   *
   * @returns {Promise<MailReplyDecisionResultEnum>}
   */
  async unbind(jobMailMessageId: number): Promise<MailReplyDecisionResultEnum> {
    const reply = await this.jobMailMessageRepository.findReply(jobMailMessageId);

    if (!reply) {
      return MailReplyDecisionResultEnum.NOT_FOUND;
    }

    if (reply.status !== JobMailMessageStatusEnum.PROCESSED || reply.applicationId === null) {
      return MailReplyDecisionResultEnum.DECIDED;
    }

    const application = await this.applicationRepository.findOne(reply.applicationId);

    await this.applicationService.removeMailEvent(jobMailMessageId);
    await this.jobMailMessageRepository.decide(jobMailMessageId, {
      status: JobMailMessageStatusEnum.UNMATCHED,
      applicationId: null,
      byOwner: true,
      archiveDue: false
    });

    if (application) {
      await this.jobMailMessageRepository.forgetCompany(registrableDomain(reply.senderDomain), application.companyKey);
    }

    this.logger.log({
      message: 'Mail reply untied by the owner',
      job_mail_message_id: jobMailMessageId,
      application_id: reply.applicationId
    });

    return MailReplyDecisionResultEnum.DONE;
  }

  /**
   * Try again the replies left in the inbox that the owner has not decided: an application may have been opened since,
   * or the sender domain learned. A reply tied now tells the owner, unless the mailbox is read again
   *
   * @param {boolean} replay
   *
   * @returns {Promise<number>} The replies tied
   */
  async retryUnmatched(replay: boolean): Promise<number> {
    const replies = (await this.jobMailMessageRepository.findUnmatched()).replies.filter(row => !row.byOwner);
    const candidates = await this.storedCandidates(replies);
    let tied = 0;

    for (const reply of replies) {
      const application = (await this.matchStored(reply, candidates)).application;

      if (!application) {
        continue;
      }

      const status = await this.tie(reply, application.applicationId, false);

      tied++;
      this.logger.log({ message: 'Mail reply tied on a later reading', job_mail_message_id: reply.jobMailMessageId, status });

      if (!replay) {
        await this.pipelineEventsService.mailReplied({
          job_mail_message_id: reply.jobMailMessageId,
          mail_status: JobMailMessageStatusEnum.PROCESSED,
          kind: reply.kind,
          status,
          company: reply.company ?? reply.senderDomain,
          summary: reply.summary ?? '',
          event_date: reply.eventDate,
          vacancy_id: application.vacancyId,
          fitting_vacancy_ids: []
        });
      }
    }

    return tied;
  }

  /**
   * Write the status of a reply into its application and mark the e-mail tied; the next reading of the mailbox
   * archives it
   *
   * @param {IMailReplyRow} reply
   * @param {number} applicationId
   * @param {boolean} byOwner
   *
   * @returns {Promise<ApplicationStatusEnum | null>} The status written, null when none
   */
  private async tie(reply: IMailReplyRow, applicationId: number, byOwner: boolean): Promise<ApplicationStatusEnum | null> {
    const event = mailReplyEvent({
      applicationId,
      jobMailMessageId: reply.jobMailMessageId,
      kind: reply.kind,
      summary: reply.summary ?? '',
      eventDate: reply.eventDate,
      receivedAt: reply.receivedAt
    });
    const written = event ? await this.applicationService.addEvent(event) : false;

    await this.jobMailMessageRepository.decide(reply.jobMailMessageId, {
      status: JobMailMessageStatusEnum.PROCESSED,
      applicationId,
      byOwner,
      archiveDue: true
    });

    return written && event ? event.status : null;
  }

  /**
   * The match of a stored reply among the applications given, those opened after it left out — the sender name is
   * never stored
   *
   * @param {IMailReplyRow} reply
   * @param {readonly IMailReplyCandidate[]} candidates
   *
   * @returns {Promise<IMailReplyMatch>}
   */
  private async matchStored(reply: IMailReplyRow, candidates: readonly IMailReplyCandidate[]): Promise<IMailReplyMatch> {
    const openedBy = this.openedBy(reply.receivedAt);

    return this.matchAmong(
      {
        company: reply.company,
        position: reply.position,
        senderName: null,
        senderDomain: reply.senderDomain,
        receivedAt: reply.receivedAt
      },
      candidates.filter(candidate => candidate.appliedAt <= openedBy)
    );
  }

  /**
   * The applications any of the stored replies may be about, in one query
   *
   * @param {readonly IMailReplyRow[]} replies
   *
   * @returns {Promise<IMailReplyCandidate[]>}
   */
  private async storedCandidates(replies: readonly IMailReplyRow[]): Promise<IMailReplyCandidate[]> {
    const latest = Math.max(0, ...replies.map(reply => reply.receivedAt.getTime()));

    return replies.length > 0 ? this.jobMailMessageRepository.findReplyCandidates(this.openedBy(new Date(latest))) : [];
  }

  /**
   * For each e-mail, the application whose company writes from its sender domain, opened before the e-mail or within a
   * day after it; null when there is none. The company writes from the domain of its vacancy, its career page or its
   * Comeet board — or from a registered domain a reply tied to the application came from, or one the owner taught it.
   * A shared domain names no company. Applications, the domains of their replies and the learned companies are read
   * once, only when there are e-mails
   *
   * @param {readonly IJobMailHeaders[]} jobMails
   *
   * @returns {Promise<Array<number | null>>} Application ids, in the order of the e-mails
   */
  async companyApplications(jobMails: readonly IJobMailHeaders[]): Promise<(number | null)[]> {
    if (jobMails.length === 0) {
      return [];
    }

    const latest = Math.max(...jobMails.map(jobMail => jobMail.receivedAt.getTime()));
    const candidates = await this.jobMailMessageRepository.findReplyCandidates(this.openedBy(new Date(latest)));
    const domains = jobMails.map(jobMail => registrableDomain(senderDomain(jobMail.senderAddress)));
    const [replied, learned] = await Promise.all([
      this.jobMailMessageRepository.findRepliedDomains(candidates.map(candidate => candidate.applicationId)),
      this.jobMailMessageRepository.findLearnedCompanies(domains.filter(domain => !isSharedDomain(domain)))
    ]);
    const repliedFrom = new Set(replied.map(row => repliedKey(row.applicationId, registrableDomain(row.senderDomain))));

    return jobMails.map((jobMail, index) => {
      const openedBy = this.openedBy(jobMail.receivedAt).getTime();
      const domain = domains[index] ?? '';
      const known = !isSharedDomain(domain);
      const learnedKey = known ? learned.get(domain) : undefined;
      const application = candidates.find(
        candidate =>
          candidate.appliedAt.getTime() <= openedBy &&
          (isCompanySender(candidate, senderDomain(jobMail.senderAddress)) ||
            (known && (repliedFrom.has(repliedKey(candidate.applicationId, domain)) || candidate.companyKey === learnedKey)))
      );

      return application?.applicationId ?? null;
    });
  }

  /**
   * The match of a reply among the applications given
   *
   * @param {IMailReplyMatchInput} input
   * @param {readonly IMailReplyCandidate[]} candidates
   *
   * @returns {Promise<IMailReplyMatch>}
   */
  private async matchAmong(input: IMailReplyMatchInput, candidates: readonly IMailReplyCandidate[]): Promise<IMailReplyMatch> {
    const learnedCompanyKey = await this.learnedCompany(input.senderDomain);

    return matchMailReply({ ...input, learnedCompanyKey, windowMs: this.windowMs() }, candidates);
  }

  /**
   * The latest moment an application of a reply may be opened: a day after the e-mail
   *
   * @param {Date} receivedAt
   *
   * @returns {Date}
   */
  private openedBy(receivedAt: Date): Date {
    return new Date(receivedAt.getTime() + APPLICATION_RECORD_GRACE_MS);
  }

  /**
   * The company the owner tied a reply from this sender domain to before
   *
   * @param {string} senderDomain
   *
   * @returns {Promise<string | null>}
   */
  private async learnedCompany(senderDomain: string): Promise<string | null> {
    const domain = registrableDomain(senderDomain);

    return isSharedDomain(domain) ? null : this.jobMailMessageRepository.findLearnedCompany(domain);
  }

  /**
   * How far from a reply an application counts as recent, `MAIL_REPLY_MATCH_WINDOW_MS`
   *
   * @returns {number}
   */
  private windowMs(): number {
    return this.configService.get('MAIL_REPLY_MATCH_WINDOW_MS', { infer: true });
  }
}
