import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ApplicationStatusEnum } from '@job-agent/shared';

import type { VacancyCardType } from '@/server/schemas/vacancy-card.schema';

import { renderWithProviders } from '../../../test/render';
import { SimilarApplications } from './similar-applications';

const SIMILAR: VacancyCardType['similarApplications'][number] = {
  applicationId: 3,
  vacancyId: 5,
  title: 'Backend Developer',
  company: 'Northwind.io',
  url: 'https://boards.example.com/northwind/5',
  appliedAt: '2026-11-18T08:00:00.000Z',
  status: ApplicationStatusEnum.RESPONDED
};

describe('SimilarApplications', () => {
  it('shows nothing without similar applications', () => {
    const { container } = renderWithProviders(<SimilarApplications applications={[]} />);

    expect(screen.queryByText('You already applied to a similar position')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
  });

  it('links each application to the page of its vacancy and to its original page in a new tab', () => {
    renderWithProviders(<SimilarApplications applications={[SIMILAR, { ...SIMILAR, applicationId: 4, vacancyId: 6 }]} />);

    expect(screen.getByText('You already applied to a similar position')).toBeDefined();
    expect(screen.getByRole('link', { name: '#5 · Backend Developer' }).getAttribute('href')).toBe('/en/vacancies/5');
    expect(screen.getByRole('link', { name: '#6 · Backend Developer' }).getAttribute('href')).toBe('/en/vacancies/6');

    const [original] = screen.getAllByRole('link', { name: 'Original' });

    expect(original?.getAttribute('href')).toBe('https://boards.example.com/northwind/5');
    expect(original?.getAttribute('target')).toBe('_blank');
    expect(original?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('writes the company, the day of the application and its status', () => {
    renderWithProviders(<SimilarApplications applications={[SIMILAR]} />);

    expect(screen.getByText(/^Northwind\.io — applied .*2026.*, Responded$/)).toBeDefined();
  });

  it('speaks the language of the page', () => {
    renderWithProviders(<SimilarApplications applications={[SIMILAR]} />, 'uk');

    expect(screen.getByText('Ви вже відгукувалися на схожу позицію')).toBeDefined();
  });
});
