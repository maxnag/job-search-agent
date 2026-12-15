import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApplicationChannelEnum, ApplicationEventSourceEnum, ApplicationStatusEnum, VacancyMatchVerdictEnum } from '@job-agent/shared';

import type { IFittingResume } from '../interfaces/application-resume.interface.js';
import type { ISimilarApplicationRow } from '../interfaces/similar-application.interface.js';
import { ApplicationRepository } from '../repositories/application.repository.js';
import { ApplicationService } from './application.service.js';

/**
 * A resume whose verdict against the vacancy fits
 *
 * @param {number} resumeId
 * @param {VacancyMatchVerdictEnum} verdict
 *
 * @returns {IFittingResume}
 */
function fitting(resumeId: number, verdict: VacancyMatchVerdictEnum): IFittingResume {
  return { profileId: resumeId, profile: `profile ${resumeId}`, verdict, resumeId, fileName: 'cv.pdf', data: {} };
}

describe('ApplicationService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ApplicationService;
  let repository: DeepMocked<ApplicationRepository>;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 29, 9));
    repository = createMock<ApplicationRepository>();
    repository.create.mockResolvedValue({ applicationId: 12, created: true });
    repository.findFittingResumes.mockResolvedValue([]);
    moduleFixture = await Test.createTestingModule({
      providers: [ApplicationService, { provide: ApplicationRepository, useValue: repository }]
    }).compile();

    subjectUnderTest = moduleFixture.get(ApplicationService);
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('opens the application with the best fitting resume, the channel told and the local day', async () => {
    repository.findFittingResumes.mockResolvedValue([fitting(5, VacancyMatchVerdictEnum.FIT), fitting(6, VacancyMatchVerdictEnum.ALMOST)]);

    await expect(subjectUnderTest.open(7, { channel: ApplicationChannelEnum.LINKEDIN })).resolves.toEqual({
      applicationId: 12,
      created: true
    });
    expect(repository.findFittingResumes).toHaveBeenCalledWith(7);
    expect(repository.create).toHaveBeenCalledWith({
      vacancyId: 7,
      resumeId: 5,
      channel: ApplicationChannelEnum.LINKEDIN,
      today: '2026-11-29'
    });
  });

  it('opens it with the current resume of the profile the owner named, the fitting ones not asked', async () => {
    repository.findCurrentResumeId.mockResolvedValue(9);

    await subjectUnderTest.open(7, { profileId: 2 });

    expect(repository.findCurrentResumeId).toHaveBeenCalledWith(2);
    expect(repository.findFittingResumes).not.toHaveBeenCalled();
    expect(repository.create).toHaveBeenCalledWith(expect.objectContaining({ resumeId: 9, channel: null }));
  });

  it('opens it without a resume when the named profile has none', async () => {
    repository.findCurrentResumeId.mockResolvedValue(undefined);

    await subjectUnderTest.open(7, { profileId: 2 });

    expect(repository.create).toHaveBeenCalledWith(expect.objectContaining({ resumeId: null }));
  });

  it('opens it without a resume and a channel when nothing fits and nothing is told', async () => {
    await subjectUnderTest.open(7);

    expect(repository.create).toHaveBeenCalledWith({ vacancyId: 7, resumeId: null, channel: null, today: '2026-11-29' });
  });

  it('opens it on the moment and the local day given — the day a reply about it came', async () => {
    const appliedAt = new Date('2026-11-20T12:00:00Z');

    await subjectUnderTest.open(7, { appliedAt });

    expect(repository.create).toHaveBeenCalledWith({ vacancyId: 7, resumeId: null, channel: null, appliedAt, today: '2026-11-20' });
  });

  it('answers the application already open as it is', async () => {
    repository.create.mockResolvedValue({ applicationId: 12, created: false });

    await expect(subjectUnderTest.open(7, { channel: ApplicationChannelEnum.EMAIL })).resolves.toEqual({
      applicationId: 12,
      created: false
    });
  });

  it('passes a failed write on', async () => {
    repository.create.mockRejectedValue(new Error('APPLICATION_NOT_FOUND'));

    await expect(subjectUnderTest.open(7)).rejects.toThrow('APPLICATION_NOT_FOUND');
  });

  describe('addEvent', () => {
    it('writes the status through the repository and logs who wrote it', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
      const event = {
        applicationId: 12,
        status: ApplicationStatusEnum.INTERVIEW,
        at: '2026-12-03',
        note: 'Invited to a call',
        source: ApplicationEventSourceEnum.MAIL,
        jobMailMessageId: 90
      };

      repository.createEvent.mockResolvedValue(true);

      await expect(subjectUnderTest.addEvent(event)).resolves.toBe(true);
      expect(repository.createEvent).toHaveBeenCalledWith(event);
      expect(log).toHaveBeenCalledWith({ message: 'Application status', application_id: 12, status: 'interview', source: 'mail' });
    });

    it('answers false and logs nothing for an application that does not exist', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      repository.createEvent.mockResolvedValue(false);

      await expect(
        subjectUnderTest.addEvent({ applicationId: 99, status: ApplicationStatusEnum.REJECTED, at: '2026-12-03', note: null })
      ).resolves.toBe(false);
      expect(log).not.toHaveBeenCalled();
    });
  });

  describe('removeMailEvent', () => {
    it('takes the status of an e-mail out through the repository and logs it', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      repository.deleteMailEvent.mockResolvedValue(12);

      await expect(subjectUnderTest.removeMailEvent(90)).resolves.toBe(12);
      expect(repository.deleteMailEvent).toHaveBeenCalledWith(90);
      expect(log).toHaveBeenCalledWith({ message: 'Application status from mail taken out', application_id: 12, job_mail_message_id: 90 });
    });

    it('logs nothing when the e-mail wrote no status', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      repository.deleteMailEvent.mockResolvedValue(undefined);

      await expect(subjectUnderTest.removeMailEvent(90)).resolves.toBeUndefined();
      expect(log).not.toHaveBeenCalled();
    });
  });

  describe('recordVacanciesClosed', () => {
    it('marks the closed vacancies in their applications on the local day and logs the ones marked', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      repository.createVacancyClosedEvents.mockResolvedValue([12]);

      await subjectUnderTest.recordVacanciesClosed([7, 8]);

      expect(repository.createVacancyClosedEvents).toHaveBeenCalledWith([7, 8], '2026-11-29');
      expect(log).toHaveBeenCalledWith({ message: 'Closed vacancies marked in applications', application_ids: [12] });
    });

    it('logs nothing when no application was marked', async () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      repository.createVacancyClosedEvents.mockResolvedValue([]);

      await subjectUnderTest.recordVacanciesClosed([7]);

      expect(log).not.toHaveBeenCalled();
    });
  });

  describe('findSimilar', () => {
    /**
     * An application to another vacancy of the country
     *
     * @param {number} vacancyId
     * @param {string} company
     * @param {string} title
     *
     * @returns {ISimilarApplicationRow}
     */
    function applied(vacancyId: number, company: string, title: string): ISimilarApplicationRow {
      return {
        applicationId: vacancyId + 100,
        vacancyId,
        title,
        company,
        url: `https://boards.example.com/${vacancyId}`,
        appliedAt: new Date('2026-11-18T08:00:00.000Z'),
        status: ApplicationStatusEnum.APPLIED
      };
    }

    beforeEach(() => {
      repository.findTarget.mockResolvedValue({ title: 'Senior Full Stack Engineer', company: 'Port.io', country: 'IL' });
    });

    it('keeps the applications of the country whose company and title both match by words, in the order read', async () => {
      repository.findInCountry.mockResolvedValue([
        applied(5, 'Port', 'Full Stack Engineer'),
        applied(6, 'Port', 'Data Engineer'),
        applied(8, 'Portainer', 'Senior Full Stack Engineer'),
        applied(9, 'Port Ltd', 'Senior Full Stack Engineer')
      ]);

      const similar = await subjectUnderTest.findSimilar(7);

      expect(repository.findTarget).toHaveBeenCalledWith(7);
      expect(repository.findInCountry).toHaveBeenCalledWith('IL', 7);
      expect(similar.map(application => application.vacancyId)).toEqual([5, 9]);
    });

    it('finds none for a vacancy of no known country, reading no applications', async () => {
      repository.findTarget.mockResolvedValue({ title: 'Senior Full Stack Engineer', company: 'Port.io', country: null });

      await expect(subjectUnderTest.findSimilar(7)).resolves.toEqual([]);
      expect(repository.findInCountry).not.toHaveBeenCalled();
    });

    it('finds none for a vacancy that does not exist', async () => {
      repository.findTarget.mockResolvedValue(undefined);

      await expect(subjectUnderTest.findSimilar(7)).resolves.toEqual([]);
      expect(repository.findInCountry).not.toHaveBeenCalled();
    });
  });
});
