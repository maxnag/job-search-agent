import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post } from '@nestjs/common';

import type { IMailReplyCount, IMailReplyList } from '@job-agent/shared';

import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { type MailReplyBindBodyType, mailReplyBindBodySchema } from '../schemas/mail-reply-bind-body.schema.js';
import { MailRepliesAPIService } from '../services/mail-replies-a-p-i.service.js';

/**
 * The replies about applications that code tied to no single application, for the web UI
 */
@Controller('api/mail-replies')
export class MailRepliesController {
  /**
   * @param {MailRepliesAPIService} mailRepliesAPIService
   */
  constructor(private readonly mailRepliesAPIService: MailRepliesAPIService) {}

  /**
   * The replies tied to no single application, the latest first
   *
   * @returns {Promise<IMailReplyList>}
   */
  @Get()
  async findAll(): Promise<IMailReplyList> {
    return this.mailRepliesAPIService.findAll();
  }

  /**
   * Number of the replies tied to no single application, for the menu
   *
   * @returns {Promise<IMailReplyCount>}
   */
  @Get('count')
  async count(): Promise<IMailReplyCount> {
    return this.mailRepliesAPIService.count();
  }

  /**
   * Tie a reply to the application of a vacancy, given by its id or by its link — a vacancy at a link is found or
   * added and its application opened
   *
   * @param {number} jobMailMessageId
   * @param {MailReplyBindBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for a wrong vacancy id or link, or both
   * @throws {NotFoundException} `MAIL_REPLY_NOT_FOUND` if there is no such reply
   * @throws {ConflictException} `MAIL_REPLY_DECIDED`, or `VACANCY_NOT_APPLIED` for a vacancy id
   *
   * @returns {Promise<IMailReplyCount>} The replies left
   */
  @Post(':id/bind')
  @HttpCode(HttpStatus.OK)
  async bind(
    @Param('id', ParseIntPipe) jobMailMessageId: number,
    @Body(new ZodValidationPipe(mailReplyBindBodySchema)) body: MailReplyBindBodyType
  ): Promise<IMailReplyCount> {
    if ('url' in body) {
      await this.mailRepliesAPIService.bindByURL(jobMailMessageId, body.url);
    } else {
      await this.mailRepliesAPIService.bind(jobMailMessageId, body.vacancyId);
    }

    return this.mailRepliesAPIService.count();
  }

  /**
   * Set a reply aside as about no application
   *
   * @param {number} jobMailMessageId
   *
   * @throws {NotFoundException} `MAIL_REPLY_NOT_FOUND` if there is no such reply
   * @throws {ConflictException} `MAIL_REPLY_DECIDED` if the reply does not wait for a decision
   *
   * @returns {Promise<IMailReplyCount>} The replies left
   */
  @Post(':id/dismiss')
  @HttpCode(HttpStatus.OK)
  async dismiss(@Param('id', ParseIntPipe) jobMailMessageId: number): Promise<IMailReplyCount> {
    await this.mailRepliesAPIService.dismiss(jobMailMessageId);

    return this.mailRepliesAPIService.count();
  }

  /**
   * Untie a reply from its application
   *
   * @param {number} jobMailMessageId
   *
   * @throws {NotFoundException} `MAIL_REPLY_NOT_FOUND` if there is no such reply
   * @throws {ConflictException} `MAIL_REPLY_DECIDED` if the reply is not tied to an application
   *
   * @returns {Promise<IMailReplyCount>} The replies left
   */
  @Post(':id/unbind')
  @HttpCode(HttpStatus.OK)
  async unbind(@Param('id', ParseIntPipe) jobMailMessageId: number): Promise<IMailReplyCount> {
    await this.mailRepliesAPIService.unbind(jobMailMessageId);

    return this.mailRepliesAPIService.count();
  }
}
