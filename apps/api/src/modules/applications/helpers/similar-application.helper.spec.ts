import { describe, expect, it } from 'vitest';

import { ApplicationStatusEnum } from '@job-agent/shared';

import { toSimilarApplication } from './similar-application.helper.js';

describe('toSimilarApplication', () => {
  it('maps a row field by field, the day of the application as ISO', () => {
    expect(
      toSimilarApplication({
        applicationId: 3,
        vacancyId: 5,
        title: 'Backend Developer',
        company: 'Northwind.io',
        url: 'https://boards.example.com/northwind/5',
        appliedAt: new Date('2026-11-18T08:00:00.000Z'),
        status: ApplicationStatusEnum.INTERVIEW
      })
    ).toEqual({
      application_id: 3,
      vacancy_id: 5,
      title: 'Backend Developer',
      company: 'Northwind.io',
      url: 'https://boards.example.com/northwind/5',
      applied_at: '2026-11-18T08:00:00.000Z',
      status: 'interview'
    });
  });
});
