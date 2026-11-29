import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ApplicationChannelEnum, VacancyActionKindEnum } from '@job-agent/shared';

import { ApplicationService } from '../../applications/services/application.service.js';
import { NotificationRepository } from '../repositories/notification.repository.js';
import { VacancyActionService } from './vacancy-action.service.js';

describe('VacancyActionService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: VacancyActionService;
  let notifications: DeepMocked<NotificationRepository>;
  let applications: DeepMocked<ApplicationService>;

  beforeEach(async () => {
    notifications = createMock<NotificationRepository>();
    applications = createMock<ApplicationService>();
    moduleFixture = await Test.createTestingModule({
      providers: [
        VacancyActionService,
        { provide: NotificationRepository, useValue: notifications },
        { provide: ApplicationService, useValue: applications }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(VacancyActionService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('stores the press of a button with the message it came from', async () => {
    await subjectUnderTest.record(7, VacancyActionKindEnum.INTERESTED, { messageId: 555 });

    expect(notifications.createAction).toHaveBeenCalledWith(7, VacancyActionKindEnum.INTERESTED, 555);
    expect(notifications.createMessage).toHaveBeenCalledWith(7, 555);
  });

  it('stores a choice made outside Telegram without a message', async () => {
    await subjectUnderTest.record(7, VacancyActionKindEnum.APPLIED);

    expect(notifications.createAction).toHaveBeenCalledWith(7, VacancyActionKindEnum.APPLIED, undefined);
    expect(notifications.createMessage).not.toHaveBeenCalled();
  });

  it.each([
    ['a new choice is stored', true],
    ['a repeat of the latest choice is not', false]
  ])('answers whether %s', async (_case, stored) => {
    notifications.createAction.mockResolvedValue(stored);

    await expect(subjectUnderTest.record(7, VacancyActionKindEnum.APPLIED)).resolves.toBe(stored);
  });

  it('opens no application for a choice other than applied', async () => {
    await subjectUnderTest.record(7, VacancyActionKindEnum.INTERESTED, { messageId: 555 });

    expect(applications.open).not.toHaveBeenCalled();
  });

  it('opens the application of applied with the channel and the profile', async () => {
    notifications.createAction.mockResolvedValue(true);

    await subjectUnderTest.record(7, VacancyActionKindEnum.APPLIED, { channel: ApplicationChannelEnum.LINKEDIN, profileId: 3 });

    expect(applications.open).toHaveBeenCalledWith(7, { channel: ApplicationChannelEnum.LINKEDIN, profileId: 3 });
  });

  it('opens the application of applied even when the choice repeats — an application already open stays as it is', async () => {
    notifications.createAction.mockResolvedValue(false);

    await expect(subjectUnderTest.record(7, VacancyActionKindEnum.APPLIED)).resolves.toBe(false);
    expect(applications.open).toHaveBeenCalledWith(7, { channel: undefined, profileId: undefined });
  });

  it('passes a failed opening of the application on', async () => {
    applications.open.mockRejectedValue(new Error('APPLICATION_NOT_FOUND'));

    await expect(subjectUnderTest.record(7, VacancyActionKindEnum.APPLIED)).rejects.toThrow('APPLICATION_NOT_FOUND');
  });

  it('passes a failed write on', async () => {
    notifications.createAction.mockRejectedValue(new Error('foreign key violation'));

    await expect(subjectUnderTest.record(7, VacancyActionKindEnum.SKIPPED, { messageId: 555 })).rejects.toThrow('foreign key violation');
  });
});
