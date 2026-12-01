import { describe, expect, it } from 'vitest';

import { HebrewRequirementEnum, SeniorityLevelEnum, WorkModeEnum } from '@job-agent/shared';

import type { IVacancyData } from '../../vacancies/interfaces/vacancy-data.interface.js';
import { readVacancyData, toStoredVacancyData } from './vacancy-data.helper.js';

/**
 * A normalized extraction as the code holds it
 */
const DATA: IVacancyData = {
  title: 'Backend Developer',
  company: 'Northwind',
  level: SeniorityLevelEnum.SENIOR,
  country: 'IL',
  city: 'Haifa',
  workMode: WorkModeEnum.HYBRID,
  requiredLanguages: [{ key: 'typescript', name: 'TypeScript', isUnknown: false }],
  preferredLanguages: [{ key: 'go', name: 'Go', isUnknown: false }],
  frameworks: [{ key: 'acme-orm', name: 'Acme ORM', isUnknown: true }],
  yearsRequired: 5,
  hebrew: HebrewRequirementEnum.NONE,
  summary: 'Builds the services of a fictional shop.',
  model: 'claude-haiku-5-5'
};

/**
 * The same extraction as `vacancy_data` stores it
 */
const STORED = {
  title: 'Backend Developer',
  company: 'Northwind',
  level: 'senior',
  country: 'IL',
  city: 'Haifa',
  work_mode: 'hybrid',
  required_languages: [{ key: 'typescript', name: 'TypeScript', is_unknown: false }],
  preferred_languages: [{ key: 'go', name: 'Go', is_unknown: false }],
  frameworks: [{ key: 'acme-orm', name: 'Acme ORM', is_unknown: true }],
  years_required: 5,
  hebrew: 'none',
  summary: 'Builds the services of a fictional shop.',
  model: 'claude-haiku-5-5'
};

describe('toStoredVacancyData', () => {
  it('writes every field under the names of the database, the skills too', () => {
    expect(toStoredVacancyData(DATA)).toEqual(STORED);
  });
});

describe('readVacancyData', () => {
  it('reads stored extraction data back as the code holds it', () => {
    expect(readVacancyData(STORED)).toEqual(DATA);
  });

  it('reads back what it stores', () => {
    expect(readVacancyData({ ...toStoredVacancyData(DATA) })).toEqual(DATA);
  });

  it('gives nothing for a vacancy not extracted yet', () => {
    expect(readVacancyData(null)).toBeUndefined();
  });

  it('gives nothing for data stored under the camelCase names', () => {
    expect(readVacancyData({ ...DATA })).toBeUndefined();
  });

  it.each([
    ['required languages', { ...STORED, required_languages: undefined }],
    ['preferred languages', { ...STORED, preferred_languages: 'TypeScript' }],
    ['frameworks', { ...STORED, frameworks: null }],
    ['Hebrew', { ...STORED, hebrew: undefined }]
  ])('gives nothing for data without %s', (_field, data) => {
    expect(readVacancyData(data)).toBeUndefined();
  });
});
