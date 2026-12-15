import { Injectable } from '@nestjs/common';

import {
  type IDashboard,
  type IDashboardActivityPoint,
  type IDashboardApplicationStatuses,
  SILENT_APPLICATION_MS
} from '@job-agent/shared';

import { localTimeZone } from '../../queues/helpers/day-schedule.helper.js';
import { funnelLinks } from '../helpers/dashboard-funnel.helper.js';
import { dashboardPeriod } from '../helpers/dashboard-period.helper.js';
import type { IDashboardActivityRows, IDashboardStatusRow, IDashboardStepCount } from '../interfaces/dashboard-row.interface.js';
import { DashboardRepository } from '../repositories/dashboard.repository.js';

/**
 * The summary of the home page
 */
@Injectable()
export class DashboardAPIService {
  /**
   * @param {DashboardRepository} dashboardRepository
   */
  constructor(private readonly dashboardRepository: DashboardRepository) {}

  /**
   * The summary of the last days, today counted, beside as many days before them; the vacancies only of the countries
   *
   * @param {number} days
   * @param {readonly string[]} countries Country codes, `NO_COUNTRY` for none; empty — every country
   *
   * @returns {Promise<IDashboard>}
   */
  async find(days: number, countries: readonly string[]): Promise<IDashboard> {
    const now = new Date();
    const period = dashboardPeriod(days, now);
    const silentBefore = new Date(now.getTime() - SILENT_APPLICATION_MS);
    const [applications, previousApplications, vacancies, previousVacancies, statuses, funnel, activity, stoppedSources] =
      await Promise.all([
        this.dashboardRepository.applicationCounts(period.current),
        this.dashboardRepository.applicationCounts(period.previous),
        this.dashboardRepository.vacancyCounts(period.current, countries),
        this.dashboardRepository.vacancyCounts(period.previous, countries),
        this.dashboardRepository.applicationStatuses(silentBefore),
        this.dashboardRepository.funnel(period.current, countries),
        this.dashboardRepository.activity(period.current, period.bucket, localTimeZone(), countries),
        this.dashboardRepository.stoppedSources()
      ]);

    return {
      days,
      bucket: period.bucket,
      applications,
      previous_applications: previousApplications,
      vacancies,
      previous_vacancies: previousVacancies,
      application_statuses: this.statuses(statuses),
      funnel: funnelLinks(funnel),
      activity: this.activity(period.steps, activity),
      stopped_sources: stoppedSources
    };
  }

  /**
   * Every application by status, the silent ones apart
   *
   * @param {IDashboardStatusRow[]} rows
   *
   * @returns {IDashboardApplicationStatuses}
   */
  private statuses(rows: readonly IDashboardStatusRow[]): IDashboardApplicationStatuses {
    return {
      statuses: rows.filter(row => row.count > 0).map(row => ({ status: row.status, count: row.count })),
      silent: rows.reduce((sum, row) => sum + row.silent, 0),
      total: rows.reduce((sum, row) => sum + row.count + row.silent, 0),
      answered: rows.reduce((sum, row) => sum + row.answered, 0)
    };
  }

  /**
   * Every step of the period with what it counted, zero where nothing happened
   *
   * @param {string[]} steps
   * @param {IDashboardActivityRows} rows
   *
   * @returns {IDashboardActivityPoint[]}
   */
  private activity(steps: readonly string[], rows: IDashboardActivityRows): IDashboardActivityPoint[] {
    const byStep = (counts: readonly IDashboardStepCount[]): Map<string, number> => new Map(counts.map(count => [count.at, count.count]));
    const vacancies = byStep(rows.vacancies);
    const applications = byStep(rows.applications);
    const answers = byStep(rows.answers);

    return steps.map(at => ({
      at,
      vacancies: vacancies.get(at) ?? 0,
      applications: applications.get(at) ?? 0,
      answers: answers.get(at) ?? 0
    }));
  }
}
