import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  ApplicationChannelEnum,
  ApplicationSortEnum,
  ApplicationStatusEnum,
  type IApplicationCard,
  type IApplicationListPage,
  SortOrderEnum
} from '@job-agent/shared';

import { ApplicationsAPIService } from '../services/applications-a-p-i.service.js';
import { ApplicationsController } from './applications.controller.js';

describe('ApplicationsController (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ApplicationsController;
  let service: DeepMocked<ApplicationsAPIService>;
  const card = { applicationId: 12 } as IApplicationCard;

  beforeEach(async () => {
    service = createMock<ApplicationsAPIService>();
    moduleFixture = await Test.createTestingModule({
      controllers: [ApplicationsController],
      providers: [{ provide: ApplicationsAPIService, useValue: service }]
    }).compile();

    subjectUnderTest = moduleFixture.get(ApplicationsController);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('answers a page of the list', async () => {
    const page = { total: 0, page: 1, pageSize: 25, applications: [] } as IApplicationListPage;
    const query = { sort: ApplicationSortEnum.STATUS_AT, order: SortOrderEnum.DESC, page: 1, pageSize: 25 };

    service.findAll.mockResolvedValue(page);

    await expect(subjectUnderTest.findAll(query)).resolves.toBe(page);
    expect(service.findAll).toHaveBeenCalledWith(query);
  });

  it('answers a card', async () => {
    service.findOne.mockResolvedValue(card);

    await expect(subjectUnderTest.findOne(12)).resolves.toBe(card);
  });

  it('passes "not found" of a card on', async () => {
    service.findOne.mockRejectedValue(new NotFoundException());

    await expect(subjectUnderTest.findOne(12)).rejects.toThrow(NotFoundException);
  });

  it('adds a status', async () => {
    const body = { status: ApplicationStatusEnum.INTERVIEW, at: '2026-11-25', note: undefined };

    service.createEvent.mockResolvedValue(card);

    await expect(subjectUnderTest.createEvent(12, body)).resolves.toBe(card);
    expect(service.createEvent).toHaveBeenCalledWith(12, body);
  });

  it('passes "not found" of a status on', async () => {
    service.createEvent.mockRejectedValue(new NotFoundException());

    await expect(
      subjectUnderTest.createEvent(12, { status: ApplicationStatusEnum.INTERVIEW, at: '2026-11-25', note: undefined })
    ).rejects.toThrow(NotFoundException);
  });

  it('changes the channel', async () => {
    service.updateChannel.mockResolvedValue(card);

    await expect(subjectUnderTest.updateChannel(12, { channel: ApplicationChannelEnum.EMAIL })).resolves.toBe(card);
    expect(service.updateChannel).toHaveBeenCalledWith(12, ApplicationChannelEnum.EMAIL);
  });

  it('passes "not found" of a channel on', async () => {
    service.updateChannel.mockRejectedValue(new NotFoundException());

    await expect(subjectUnderTest.updateChannel(12, { channel: ApplicationChannelEnum.EMAIL })).rejects.toThrow(NotFoundException);
  });
});
