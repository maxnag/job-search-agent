import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { IMailReplyCount, IMailReplyList, IMailReplyListItem } from '@job-agent/shared';

import { MailReplyDecisionResultEnum } from '../../job-mail/enums/mail-reply-decision-result.enum.js';
import type { IUnmatchedMailReply } from '../../job-mail/interfaces/mail-reply-decision.interface.js';
import { MailReplyDecisionService } from '../../job-mail/services/mail-reply-decision.service.js';
import { MailRepliesAPIErrorCodeEnum } from '../enums/mail-replies-a-p-i-error-code.enum.js';

/**
 * A `Message-ID` header is written in angle brackets
 *
 * @type {RegExp}
 */
const MESSAGE_ID_PATTERN = /^<[^<>\s]+>$/;

/**
 * What the web UI reads and decides about the replies tied to no single application: the list, a tie to the
 * application of a vacancy by its id or by its link, setting one aside, untying one
 */
@Injectable()
export class MailRepliesAPIService {
  /**
   * @param {MailReplyDecisionService} mailReplyDecisionService
   */
  constructor(private readonly mailReplyDecisionService: MailReplyDecisionService) {}

  /**
   * The replies tied to no single application, the latest first
   *
   * @returns {Promise<IMailReplyList>}
   */
  async findAll(): Promise<IMailReplyList> {
    const { total, replies } = await this.mailReplyDecisionService.findUnmatched();

    return { total, mail_replies: replies.map(reply => this.item(reply)) };
  }

  /**
   * Number of the replies tied to no single application
   *
   * @returns {Promise<IMailReplyCount>}
   */
  async count(): Promise<IMailReplyCount> {
    return { total: await this.mailReplyDecisionService.countUnmatched() };
  }

  /**
   * Tie a reply to the application of a vacancy
   *
   * @param {number} jobMailMessageId
   * @param {number} vacancyId
   *
   * @throws {NotFoundException} `MAIL_REPLY_NOT_FOUND` if there is no such reply
   * @throws {ConflictException} `MAIL_REPLY_DECIDED` if the reply does not wait for a decision
   * @throws {ConflictException} `VACANCY_NOT_APPLIED` if the vacancy has no application
   *
   * @returns {Promise<void>}
   */
  async bind(jobMailMessageId: number, vacancyId: number): Promise<void> {
    this.check(await this.mailReplyDecisionService.bind(jobMailMessageId, vacancyId), jobMailMessageId, vacancyId);
  }

  /**
   * Tie a reply to the application of the vacancy at a link: the vacancy is found or added, its application opened
   *
   * @param {number} jobMailMessageId
   * @param {string} url
   *
   * @throws {NotFoundException} `MAIL_REPLY_NOT_FOUND` if there is no such reply
   * @throws {ConflictException} `MAIL_REPLY_DECIDED` if the reply does not wait for a decision
   *
   * @returns {Promise<void>}
   */
  async bindByURL(jobMailMessageId: number, url: string): Promise<void> {
    this.check(await this.mailReplyDecisionService.bindByURL(jobMailMessageId, url), jobMailMessageId);
  }

  /**
   * Set a reply aside as about no application
   *
   * @param {number} jobMailMessageId
   *
   * @throws {NotFoundException} `MAIL_REPLY_NOT_FOUND` if there is no such reply
   * @throws {ConflictException} `MAIL_REPLY_DECIDED` if the reply does not wait for a decision
   *
   * @returns {Promise<void>}
   */
  async dismiss(jobMailMessageId: number): Promise<void> {
    this.check(await this.mailReplyDecisionService.dismiss(jobMailMessageId), jobMailMessageId);
  }

  /**
   * Untie a reply from its application
   *
   * @param {number} jobMailMessageId
   *
   * @throws {NotFoundException} `MAIL_REPLY_NOT_FOUND` if there is no such reply
   * @throws {ConflictException} `MAIL_REPLY_DECIDED` if the reply is not tied to an application
   *
   * @returns {Promise<void>}
   */
  async unbind(jobMailMessageId: number): Promise<void> {
    this.check(await this.mailReplyDecisionService.unbind(jobMailMessageId), jobMailMessageId);
  }

  /**
   * Turn what a decision did into the error of the route, none when it was done
   *
   * @param {MailReplyDecisionResultEnum} result
   * @param {number} jobMailMessageId
   * @param {number} [vacancyId]
   *
   * @throws {NotFoundException} `MAIL_REPLY_NOT_FOUND`
   * @throws {ConflictException} `MAIL_REPLY_DECIDED` or `VACANCY_NOT_APPLIED`
   *
   * @returns {void}
   */
  private check(result: MailReplyDecisionResultEnum, jobMailMessageId: number, vacancyId?: number): void {
    switch (result) {
      case MailReplyDecisionResultEnum.DONE: {
        return;
      }

      case MailReplyDecisionResultEnum.NOT_FOUND: {
        throw new NotFoundException({
          code: MailRepliesAPIErrorCodeEnum.MAIL_REPLY_NOT_FOUND,
          message: `There is no reply ${jobMailMessageId}`
        });
      }

      case MailReplyDecisionResultEnum.DECIDED: {
        throw new ConflictException({
          code: MailRepliesAPIErrorCodeEnum.MAIL_REPLY_DECIDED,
          message: `The reply ${jobMailMessageId} is decided already`
        });
      }

      case MailReplyDecisionResultEnum.NOT_APPLIED: {
        throw new ConflictException({
          code: MailRepliesAPIErrorCodeEnum.VACANCY_NOT_APPLIED,
          message: `The vacancy ${vacancyId} has no application`
        });
      }
    }
  }

  /**
   * A reply of the list as the API answers it
   *
   * @param {IUnmatchedMailReply} unmatched
   *
   * @returns {IMailReplyListItem}
   */
  private item({ reply, fitting }: IUnmatchedMailReply): IMailReplyListItem {
    return {
      job_mail_message_id: reply.jobMailMessageId,
      kind: reply.kind,
      company: reply.company,
      position: reply.position,
      summary: reply.summary,
      event_date: reply.eventDate,
      sender_domain: reply.senderDomain,
      received_at: reply.receivedAt.toISOString(),
      message_id: MESSAGE_ID_PATTERN.test(reply.messageKey) ? reply.messageKey : null,
      fitting: fitting.map(candidate => ({
        application_id: candidate.applicationId,
        vacancy_id: candidate.vacancyId,
        title: candidate.title,
        company: candidate.company
      }))
    };
  }
}
