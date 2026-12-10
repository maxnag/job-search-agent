import { Injectable, Logger, NotFoundException } from '@nestjs/common';

import {
  APPLICATION_NO_CHANNEL,
  type ApplicationChannelEnum,
  ApplicationEventSourceEnum,
  type IApplicationCard,
  type IApplicationListItem,
  type IApplicationListPage
} from '@job-agent/shared';

import { applyURL } from '../../applications/helpers/apply-url.helper.js';
import type { IApplicationRow } from '../../applications/interfaces/application-filter.interface.js';
import { ApplicationRepository } from '../../applications/repositories/application.repository.js';
import { ApplicationService } from '../../applications/services/application.service.js';
import { ApplicationsAPIErrorCodeEnum } from '../enums/applications-a-p-i-error-code.enum.js';
import type { ApplicationEventBodyType } from '../schemas/application-event-body.schema.js';
import type { ApplicationListQueryType } from '../schemas/application-list-query.schema.js';

/**
 * What the web UI reads and writes about the applications: the list, one application with its history, a new status,
 * the channel. Statuses change only here — never from Telegram or the MCP server
 */
@Injectable()
export class ApplicationsAPIService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(ApplicationsAPIService.name);

  /**
   * @param {ApplicationService} applicationService
   * @param {ApplicationRepository} applicationRepository
   */
  constructor(
    private readonly applicationService: ApplicationService,
    private readonly applicationRepository: ApplicationRepository
  ) {}

  /**
   * One page of the applications the query selects
   *
   * @param {ApplicationListQueryType} query
   *
   * @returns {Promise<IApplicationListPage>}
   */
  async findAll(query: ApplicationListQueryType): Promise<IApplicationListPage> {
    const { page, pageSize, sort, order, q, status, channel, country, sinceDays, viewed } = query;
    const channels = channel?.filter((value): value is ApplicationChannelEnum => value !== APPLICATION_NO_CHANNEL);
    const result = await this.applicationRepository.findPage(
      {
        query: q,
        statuses: status,
        channels,
        noChannel: channel?.includes(APPLICATION_NO_CHANNEL),
        countries: country,
        sinceDays,
        viewed
      },
      { page, pageSize, sort, order }
    );

    return { total: result.total, page, page_size: pageSize, applications: result.applications.map(row => this.item(row)) };
  }

  /**
   * One application with its vacancy, its resume and its history
   *
   * @param {number} applicationId
   *
   * @throws {NotFoundException} `APPLICATION_NOT_FOUND` if there is no such application
   *
   * @returns {Promise<IApplicationCard>}
   */
  async findOne(applicationId: number): Promise<IApplicationCard> {
    const row = await this.applicationRepository.findOne(applicationId);

    if (!row) {
      throw this.notFound(applicationId);
    }

    const [events, resume] = await Promise.all([
      this.applicationRepository.findEvents(applicationId),
      row.resumeId === null ? undefined : this.applicationRepository.findResume(row.resumeId)
    ]);

    return {
      application_id: row.applicationId,
      status: row.status,
      channel: row.channel,
      applied_at: row.appliedAt.toISOString(),
      status_at: row.statusAt,
      is_viewed: row.isViewed,
      vacancy: {
        vacancy_id: row.vacancyId,
        title: row.title,
        company: row.company,
        company_key: row.companyKey,
        city: row.city,
        country: row.country,
        stage: row.stage,
        apply_url: applyURL(row.url, row.textURL)
      },
      resume: resume ? { resume_id: resume.resumeId, profile: resume.profile, file_name: resume.fileName } : null,
      events: events.map(event => ({
        application_event_id: event.applicationEventId,
        status: event.status,
        at: event.at,
        note: event.note,
        source: event.source,
        job_mail_message_id: event.jobMailMessageId
      }))
    };
  }

  /**
   * Add a status to the history of an application and answer the application as it is now
   *
   * @param {number} applicationId
   * @param {ApplicationEventBodyType} body
   *
   * @throws {NotFoundException} `APPLICATION_NOT_FOUND` if there is no such application
   *
   * @returns {Promise<IApplicationCard>}
   */
  async createEvent(applicationId: number, body: ApplicationEventBodyType): Promise<IApplicationCard> {
    const created = await this.applicationService.addEvent({
      applicationId,
      status: body.status,
      at: body.at,
      note: body.note ?? null,
      source: ApplicationEventSourceEnum.WEB
    });

    if (!created) {
      throw this.notFound(applicationId);
    }

    return this.findOne(applicationId);
  }

  /**
   * Set how an application was sent and answer the application as it is now
   *
   * @param {number} applicationId
   * @param {ApplicationChannelEnum} channel
   *
   * @throws {NotFoundException} `APPLICATION_NOT_FOUND` if there is no such application
   *
   * @returns {Promise<IApplicationCard>}
   */
  async updateChannel(applicationId: number, channel: ApplicationChannelEnum): Promise<IApplicationCard> {
    const updated = await this.applicationRepository.updateChannel(applicationId, channel);

    if (!updated) {
      throw this.notFound(applicationId);
    }

    this.logger.log({ message: 'Application channel', application_id: applicationId, channel });

    return this.findOne(applicationId);
  }

  /**
   * An application of the list as the API answers it
   *
   * @param {IApplicationRow} row
   *
   * @returns {IApplicationListItem}
   */
  private item(row: IApplicationRow): IApplicationListItem {
    return {
      application_id: row.applicationId,
      vacancy_id: row.vacancyId,
      title: row.title,
      company: row.company,
      company_key: row.companyKey,
      country: row.country,
      stage: row.stage,
      status: row.status,
      channel: row.channel,
      applied_at: row.appliedAt.toISOString(),
      status_at: row.statusAt,
      is_viewed: row.isViewed
    };
  }

  /**
   * The error of an unknown application
   *
   * @param {number} applicationId
   *
   * @returns {NotFoundException}
   */
  private notFound(applicationId: number): NotFoundException {
    return new NotFoundException({
      code: ApplicationsAPIErrorCodeEnum.APPLICATION_NOT_FOUND,
      message: `There is no application ${applicationId}`
    });
  }
}
