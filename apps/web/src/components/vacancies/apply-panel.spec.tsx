import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { ApplicationChannelEnum, ApplicationStatusEnum, VacancyMatchVerdictEnum } from '@job-agent/shared';

import type { VacancyCardType } from '@/server/schemas/vacancy-card.schema';

import { renderWithProviders } from '../../../test/render';
import { ApplyPanel } from './apply-panel';

const CONTACTS = {
  name: 'Olena Kovalenko',
  email: 'olena@example.com',
  phone: '+972 50 123 4567',
  city: 'Haifa',
  linkedin: 'https://linkedin.com/in/olena-k',
  github: null,
  links: ['https://olena.example.dev']
};

const APPLY: VacancyCardType['apply'] = {
  url: 'https://boards.example.com/northwind/7',
  channel: ApplicationChannelEnum.FORM,
  profiles: [
    { profileId: 1, profile: 'developer', verdict: VacancyMatchVerdictEnum.FIT, resumeId: 5, fileName: 'cv.pdf', contacts: CONTACTS },
    { profileId: 2, profile: 'lead', verdict: VacancyMatchVerdictEnum.ALMOST, resumeId: 6, fileName: 'lead.pdf', contacts: null }
  ]
};

describe('ApplyPanel', () => {
  it('opens the page to apply on in a new tab', () => {
    renderWithProviders(<ApplyPanel apply={APPLY} application={null} />);

    const link = screen.getByRole('link', { name: /Open the vacancy to apply/ });

    expect(link.getAttribute('href')).toBe(APPLY.url);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('lists the contacts of the best profile with a copy button each, a missing one left out, and the resume PDF', () => {
    renderWithProviders(<ApplyPanel apply={APPLY} application={null} />);

    expect(screen.getByText('Olena Kovalenko')).toBeDefined();
    expect(screen.getByText('olena@example.com')).toBeDefined();
    expect(screen.getByText('+972 50 123 4567')).toBeDefined();
    expect(screen.getByText('https://linkedin.com/in/olena-k')).toBeDefined();
    expect(screen.getByText('https://olena.example.dev')).toBeDefined();
    expect(screen.queryByText('GitHub')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Copy' })).toHaveLength(6);
    expect(screen.getByRole('link', { name: /cv\.pdf/ }).getAttribute('href')).toBe('/api/resume-files/5');
  });

  it('switches to another profile: its resume, and a hint when its version has no contacts yet', async () => {
    renderWithProviders(<ApplyPanel apply={APPLY} application={null} />);

    await userEvent.click(screen.getByRole('radio', { name: 'lead' }));

    expect(screen.getByText(/has no contacts yet/)).toBeDefined();
    expect(screen.queryByText('olena@example.com')).toBeNull();
    expect(screen.getByRole('link', { name: /lead\.pdf/ }).getAttribute('href')).toBe('/api/resume-files/6');
  });

  it('offers no profile switch when one profile fits', () => {
    renderWithProviders(<ApplyPanel apply={{ ...APPLY, profiles: APPLY.profiles.slice(0, 1) }} application={null} />);

    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('says there are no contacts to offer when no profile fits', () => {
    renderWithProviders(<ApplyPanel apply={{ ...APPLY, profiles: [] }} application={null} />);

    expect(screen.getByText('No profile fits this vacancy — there are no contacts to offer.')).toBeDefined();
    expect(screen.getByRole('link', { name: /Open the vacancy to apply/ })).toBeDefined();
  });

  it('shows the status of the application and leads to it', () => {
    renderWithProviders(
      <ApplyPanel
        apply={APPLY}
        application={{ applicationId: 12, status: ApplicationStatusEnum.OFFER, channel: null, appliedAt: '2026-11-20T09:00:00.000Z' }}
      />
    );

    expect(screen.getByText('Offer')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Open the application' }).getAttribute('href')).toBe('/en/applications/12');
  });
});
