import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  APPLICATION_NO_CHANNEL,
  ApplicationChannelEnum,
  ApplicationEventSourceEnum,
  ApplicationSortEnum,
  ApplicationStatusEnum,
  SortOrderEnum,
  VacancyStageEnum
} from '@job-agent/shared';

import type { IApplicationRow } from '../../applications/interfaces/application-filter.interface.js';
import { ApplicationRepository } from '../../applications/repositories/application.repository.js';
import { ApplicationService } from '../../applications/services/application.service.js';
import { applicationListQuerySchema } from '../schemas/application-list-query.schema.js';
import { ApplicationsAPIService } from './applications-a-p-i.service.js';

const ROW: IApplicationRow = {
  applicationId: 12,
  vacancyId: 7,
  title: 'Backend Developer',
  company: 'Northwind',
  companyKey: 'northwind',
  city: 'Haifa',
  country: 'IL',
  stage: VacancyStageEnum.EXTRACTED,
  url: 'https://www.linkedin.com/jobs/view/7',
  textURL: 'https://boards.example.com/northwind/7',
  status: ApplicationStatusEnum.INTERVIEW,
  channel: ApplicationChannelEnum.FORM,
  appliedAt: new Date('2026-11-21T09:00:00Z'),
  statusAt: '2026-11-25',
  resumeId: 5,
  isViewed: false
};

const QUERY = applicationListQuerySchema.parse({ page: '2' });

describe('ApplicationsAPIService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ApplicationsAPIService;
  let repository: DeepMocked<ApplicationRepository>;
  let applicationService: DeepMocked<ApplicationService>;

  beforeEach(async () => {
    repository = createMock<ApplicationRepository>();
    repository.findPage.mockResolvedValue({ total: 0, applications: [] });
    repository.findOne.mockResolvedValue(ROW);
    repository.findEvents.mockResolvedValue([
      {
        applicationEventId: 1,
        status: ApplicationStatusEnum.APPLIED,
        at: '2026-11-21',
        note: null,
        source: ApplicationEventSourceEnum.WEB,
        jobMailMessageId: null
      },
      {
        applicationEventId: 2,
        status: ApplicationStatusEnum.INTERVIEW,
        at: '2026-11-25',
        note: 'Invited to a call',
        source: ApplicationEventSourceEnum.MAIL,
        jobMailMessageId: 90
      }
    ]);
    repository.findResume.mockResolvedValue({ resumeId: 5, profile: 'developer', fileName: 'cv.pdf' });
    applicationService = createMock<ApplicationService>();
    moduleFixture = await Test.createTestingModule({
      providers: [
        ApplicationsAPIService,
        { provide: ApplicationService, useValue: applicationService },
        { provide: ApplicationRepository, useValue: repository }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(ApplicationsAPIService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('findAll', () => {
    it('maps the query onto the filter and shapes the page, the dates as ISO strings', async () => {
      repository.findPage.mockResolvedValue({ total: 41, applications: [ROW] });

      await expect(
        subjectUnderTest.findAll({
          ...QUERY,
          q: 'north',
          status: [ApplicationStatusEnum.INTERVIEW],
          channel: [ApplicationChannelEnum.EMAIL],
          country: ['IL'],
          sinceDays: 30
        })
      ).resolves.toEqual({
        total: 41,
        page: 2,
        page_size: 25,
        applications: [
          {
            application_id: 12,
            vacancy_id: 7,
            title: 'Backend Developer',
            company: 'Northwind',
            company_key: 'northwind',
            country: 'IL',
            stage: VacancyStageEnum.EXTRACTED,
            status: ApplicationStatusEnum.INTERVIEW,
            channel: ApplicationChannelEnum.FORM,
            applied_at: '2026-11-21T09:00:00.000Z',
            status_at: '2026-11-25',
            is_viewed: false
          }
        ]
      });
      expect(repository.findPage).toHaveBeenCalledWith(
        {
          query: 'north',
          statuses: [ApplicationStatusEnum.INTERVIEW],
          channels: [ApplicationChannelEnum.EMAIL],
          noChannel: false,
          countries: ['IL'],
          sinceDays: 30
        },
        { page: 2, pageSize: 25, sort: ApplicationSortEnum.STATUS_AT, order: SortOrderEnum.DESC }
      );
    });

    it('tells «no channel» apart from the channels', async () => {
      await subjectUnderTest.findAll({ ...QUERY, channel: [APPLICATION_NO_CHANNEL, ApplicationChannelEnum.LINKEDIN] });

      expect(repository.findPage).toHaveBeenCalledWith(
        expect.objectContaining({ channels: [ApplicationChannelEnum.LINKEDIN], noChannel: true }),
        expect.anything()
      );
    });

    it('filters nothing it was not asked to', async () => {
      await subjectUnderTest.findAll(QUERY);

      expect(repository.findPage).toHaveBeenCalledWith(
        { query: undefined, statuses: undefined, channels: undefined, noChannel: undefined, countries: undefined, sinceDays: undefined },
        expect.anything()
      );
    });
  });

  describe('findOne', () => {
    it('shapes the card with the vacancy, the page to apply on, the resume and the history', async () => {
      await expect(subjectUnderTest.findOne(12)).resolves.toEqual({
        application_id: 12,
        status: ApplicationStatusEnum.INTERVIEW,
        channel: ApplicationChannelEnum.FORM,
        applied_at: '2026-11-21T09:00:00.000Z',
        status_at: '2026-11-25',
        is_viewed: false,
        vacancy: {
          vacancy_id: 7,
          title: 'Backend Developer',
          company: 'Northwind',
          company_key: 'northwind',
          city: 'Haifa',
          country: 'IL',
          stage: VacancyStageEnum.EXTRACTED,
          apply_url: 'https://boards.example.com/northwind/7'
        },
        resume: { resume_id: 5, profile: 'developer', file_name: 'cv.pdf' },
        events: [
          {
            application_event_id: 1,
            status: ApplicationStatusEnum.APPLIED,
            at: '2026-11-21',
            note: null,
            source: 'web',
            job_mail_message_id: null
          },
          {
            application_event_id: 2,
            status: ApplicationStatusEnum.INTERVIEW,
            at: '2026-11-25',
            note: 'Invited to a call',
            source: 'mail',
            job_mail_message_id: 90
          }
        ]
      });
    });

    it('gives no resume to an application opened without one, and asks for none', async () => {
      repository.findOne.mockResolvedValue({ ...ROW, resumeId: null });

      await expect(subjectUnderTest.findOne(12)).resolves.toMatchObject({ resume: null });
      expect(repository.findResume).not.toHaveBeenCalled();
    });

    it('gives no resume when the version is gone', async () => {
      repository.findResume.mockResolvedValue(undefined);

      await expect(subjectUnderTest.findOne(12)).resolves.toMatchObject({ resume: null });
    });

    it('answers APPLICATION_NOT_FOUND for an application that does not exist', async () => {
      repository.findOne.mockResolvedValue(undefined);

      await expect(subjectUnderTest.findOne(12)).rejects.toThrow(NotFoundException);
      await expect(subjectUnderTest.findOne(12)).rejects.toMatchObject({ response: { code: 'APPLICATION_NOT_FOUND' } });
    });
  });

  describe('createEvent', () => {
    it('stores the status as one the owner set in the web, and answers the card read again', async () => {
      applicationService.addEvent.mockResolvedValue(true);

      await expect(
        subjectUnderTest.createEvent(12, { status: ApplicationStatusEnum.OFFER, at: '2026-11-28', note: 'offer by phone' })
      ).resolves.toMatchObject({ application_id: 12 });
      expect(applicationService.addEvent).toHaveBeenCalledWith({
        applicationId: 12,
        status: ApplicationStatusEnum.OFFER,
        at: '2026-11-28',
        note: 'offer by phone',
        source: 'web'
      });
      expect(repository.findOne).toHaveBeenCalledWith(12);
    });

    it('stores a status without a note as null', async () => {
      applicationService.addEvent.mockResolvedValue(true);

      await subjectUnderTest.createEvent(12, { status: ApplicationStatusEnum.REJECTED, at: '2026-11-28', note: undefined });

      expect(applicationService.addEvent).toHaveBeenCalledWith(expect.objectContaining({ note: null }));
    });

    it('answers APPLICATION_NOT_FOUND when there is no application to add it to', async () => {
      applicationService.addEvent.mockResolvedValue(false);

      await expect(
        subjectUnderTest.createEvent(12, { status: ApplicationStatusEnum.REJECTED, at: '2026-11-28', note: undefined })
      ).rejects.toThrow(NotFoundException);
      expect(repository.findOne).not.toHaveBeenCalled();
    });
  });

  describe('updateChannel', () => {
    it('changes the channel and answers the card read again', async () => {
      repository.updateChannel.mockResolvedValue(true);

      await expect(subjectUnderTest.updateChannel(12, ApplicationChannelEnum.EMAIL)).resolves.toMatchObject({ application_id: 12 });
      expect(repository.updateChannel).toHaveBeenCalledWith(12, ApplicationChannelEnum.EMAIL);
    });

    it('answers APPLICATION_NOT_FOUND when there is no application to change', async () => {
      repository.updateChannel.mockResolvedValue(false);

      await expect(subjectUnderTest.updateChannel(12, ApplicationChannelEnum.EMAIL)).rejects.toThrow(NotFoundException);
    });
  });
});
