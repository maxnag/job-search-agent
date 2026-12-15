import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ApplicationStatusEnum } from '@job-agent/shared';

import type { IDashboardRange } from '../interfaces/dashboard-period.interface.js';
import { DashboardRepository } from '../repositories/dashboard.repository.js';
import { DashboardAPIService } from './dashboard-a-p-i.service.js';

/** 2026-12-15 10:30 local time */
const NOW = new Date(2026, 11, 15, 10, 30);

const COUNTS = { sent: 5, answered: 2, rejected: 1, interviews: 1, offers: 0 };

const PREVIOUS_COUNTS = { sent: 3, answered: 1, rejected: 1, interviews: 0, offers: 0 };

describe('DashboardAPIService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: DashboardAPIService;
  let repository: DeepMocked<DashboardRepository>;

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    repository = createMock<DashboardRepository>();
    repository.applicationCounts.mockImplementation(async (range: IDashboardRange) =>
      Promise.resolve(range.to.getTime() === NOW.getTime() ? COUNTS : PREVIOUS_COUNTS)
    );
    repository.vacancyCounts.mockImplementation(async (range: IDashboardRange) =>
      Promise.resolve(range.to.getTime() === NOW.getTime() ? { found: 40, matched: 6 } : { found: 30, matched: 4 })
    );
    repository.applicationStatuses.mockResolvedValue([
      { status: 'applied' as ApplicationStatusEnum, count: 2, silent: 1, answered: 0 },
      { status: 'responded' as ApplicationStatusEnum, count: 3, silent: 2, answered: 0 },
      { status: 'rejected' as ApplicationStatusEnum, count: 4, silent: 0, answered: 4 },
      { status: 'offer' as ApplicationStatusEnum, count: 0, silent: 0, answered: 0 }
    ]);
    repository.funnel.mockResolvedValue([]);
    repository.activity.mockResolvedValue({
      vacancies: [{ at: '2026-12-15', count: 9 }],
      applications: [{ at: '2026-12-10', count: 2 }],
      answers: [{ at: '2026-12-15', count: 1 }]
    });
    repository.stoppedSources.mockResolvedValue(2);
    moduleFixture = await Test.createTestingModule({
      providers: [DashboardAPIService, { provide: DashboardRepository, useValue: repository }]
    }).compile();

    subjectUnderTest = moduleFixture.get(DashboardAPIService);
  });

  afterEach(async () => {
    vi.useRealTimers();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('answers the period beside the period before it', async () => {
    const dashboard = await subjectUnderTest.find(7, ['IL']);

    expect(dashboard.days).toBe(7);
    expect(dashboard.bucket as string).toBe('day');
    expect(dashboard.applications).toEqual(COUNTS);
    expect(dashboard.previous_applications).toEqual(PREVIOUS_COUNTS);
    expect(dashboard.vacancies).toEqual({ found: 40, matched: 6 });
    expect(dashboard.previous_vacancies).toEqual({ found: 30, matched: 4 });
    expect(dashboard.stopped_sources).toBe(2);
  });

  it('counts the vacancies only in the countries asked for', async () => {
    await subjectUnderTest.find(7, ['none', 'UA']);

    expect(repository.vacancyCounts).toHaveBeenCalledWith(expect.anything(), ['none', 'UA']);
    expect(repository.funnel).toHaveBeenCalledWith(expect.anything(), ['none', 'UA']);
    expect(repository.activity).toHaveBeenCalledWith(expect.anything(), 'day', expect.any(String), ['none', 'UA']);
  });

  it('takes as silent an application sent more than 14 days ago', async () => {
    await subjectUnderTest.find(7, []);

    expect(repository.applicationStatuses).toHaveBeenCalledWith(new Date(2026, 11, 1, 10, 30));
  });

  it('sums the statuses, the silent ones apart, and leaves out a status with no application', async () => {
    const { application_statuses } = await subjectUnderTest.find(7, []);

    expect(application_statuses).toEqual({
      statuses: [
        { status: 'applied', count: 2 },
        { status: 'responded', count: 3 },
        { status: 'rejected', count: 4 }
      ],
      silent: 3,
      total: 12,
      answered: 4
    });
  });

  it('gives every step of the period, zero where nothing happened', async () => {
    const { activity } = await subjectUnderTest.find(7, []);

    expect(activity).toHaveLength(8);
    expect(activity[0]).toEqual({ at: '2026-12-08', vacancies: 0, applications: 0, answers: 0 });
    expect(activity[2]).toEqual({ at: '2026-12-10', vacancies: 0, applications: 2, answers: 0 });
    expect(activity[7]).toEqual({ at: '2026-12-15', vacancies: 9, applications: 0, answers: 1 });
  });

  it('builds the funnel from the groups of vacancies', async () => {
    repository.funnel.mockResolvedValue([
      {
        screened: false,
        closed: false,
        hasVerdict: true,
        matched: true,
        lastAction: null,
        status: null,
        answered: false,
        autoReplied: false,
        interview: false,
        offer: false,
        rejected: false,
        count: 3
      }
    ]);

    const { funnel } = await subjectUnderTest.find(1, []);

    expect(funnel).toEqual([
      { source: 'found', target: 'matched', value: 3 },
      { source: 'matched', target: 'no_choice', value: 3 }
    ]);
  });
});
