import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ATSKindEnum, ApplicationChannelEnum, ApplicationStatusEnum, ApplyFormFieldEnum, VacancyMatchVerdictEnum } from '@job-agent/shared';

import { fillApplyFormAction } from '@/app/[locale]/vacancies/actions';
import type { VacancyCardType } from '@/server/schemas/vacancy-card.schema';
import { ApplyFormErrorEnum } from '@/vacancies/apply-form-error.enum';

import { renderWithProviders } from '../../../test/render';
import { ApplyPanel } from './apply-panel';

vi.mock('@/app/[locale]/vacancies/actions', () => ({ fillApplyFormAction: vi.fn() }));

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
  ],
  autofill: null
};

const AUTOFILL: VacancyCardType['apply'] = { ...APPLY, autofill: { ats: ATSKindEnum.GREENHOUSE } };

describe('ApplyPanel', () => {
  afterEach(() => {
    vi.mocked(fillApplyFormAction).mockReset();
  });

  it('opens the page to apply on in a new tab', () => {
    renderWithProviders(<ApplyPanel vacancyId={7} phone={false} apply={APPLY} application={null} />);

    const link = screen.getByRole('link', { name: /Open the vacancy to apply/ });

    expect(link.getAttribute('href')).toBe(APPLY.url);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('lists the contacts of the best profile with a copy button each, a missing one left out, and the resume PDF', () => {
    renderWithProviders(<ApplyPanel vacancyId={7} phone={false} apply={APPLY} application={null} />);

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
    renderWithProviders(<ApplyPanel vacancyId={7} phone={false} apply={APPLY} application={null} />);

    await userEvent.click(screen.getByRole('radio', { name: 'lead' }));

    expect(screen.getByText(/has no contacts yet/)).toBeDefined();
    expect(screen.queryByText('olena@example.com')).toBeNull();
    expect(screen.getByRole('link', { name: /lead\.pdf/ }).getAttribute('href')).toBe('/api/resume-files/6');
  });

  it('offers no profile switch when one profile fits', () => {
    renderWithProviders(
      <ApplyPanel vacancyId={7} phone={false} apply={{ ...APPLY, profiles: APPLY.profiles.slice(0, 1) }} application={null} />
    );

    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('says there are no contacts to offer when no profile fits', () => {
    renderWithProviders(<ApplyPanel vacancyId={7} phone={false} apply={{ ...APPLY, profiles: [] }} application={null} />);

    expect(screen.getByText('No profile fits this vacancy — there are no contacts to offer.')).toBeDefined();
    expect(screen.getByRole('link', { name: /Open the vacancy to apply/ })).toBeDefined();
  });

  it('shows the status of the application and leads to it', () => {
    renderWithProviders(
      <ApplyPanel
        vacancyId={7}
        phone={false}
        apply={APPLY}
        application={{ applicationId: 12, status: ApplicationStatusEnum.OFFER, channel: null, appliedAt: '2026-11-20T09:00:00.000Z' }}
      />
    );

    expect(screen.getByText('Offer')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Open the application' }).getAttribute('href')).toBe('/en/applications/12');
  });

  describe('the button that fills in the form', () => {
    it.each([
      ['a vacancy with no form the agent knows', APPLY, false],
      ['a phone — the form opens on the computer', AUTOFILL, true],
      ['no profile that fits', { ...AUTOFILL, profiles: [] }, false]
    ])('is not offered for %s', (_case, apply, phone) => {
      renderWithProviders(<ApplyPanel vacancyId={7} phone={phone} apply={apply} application={null} />);

      expect(screen.queryByRole('button', { name: 'Fill in the form' })).toBeNull();
    });

    it('fills in the form from the resume of the chosen profile and tells what was filled and what was not found', async () => {
      vi.mocked(fillApplyFormAction).mockResolvedValue({
        answer: {
          ats: ATSKindEnum.GREENHOUSE,
          filled: [ApplyFormFieldEnum.FIRST_NAME, ApplyFormFieldEnum.EMAIL, ApplyFormFieldEnum.RESUME],
          missing: [ApplyFormFieldEnum.GITHUB]
        },
        error: null
      });
      renderWithProviders(<ApplyPanel vacancyId={7} phone={false} apply={AUTOFILL} application={null} />);

      await userEvent.click(screen.getByRole('button', { name: 'Fill in the form' }));

      expect(await screen.findByText('The form is filled in — it is open in the browser on the computer')).toBeDefined();
      expect(screen.getByText('Filled in: first name, e-mail, resume')).toBeDefined();
      expect(screen.getByText('Not found in the form: GitHub')).toBeDefined();
      expect(screen.getByText(/send it yourself — then press Applied/)).toBeDefined();

      const form = vi.mocked(fillApplyFormAction).mock.calls[0]?.[1];

      expect(form?.get('vacancy_id')).toBe('7');
      expect(form?.get('profile_id')).toBe('1');
    });

    it('says nothing is missing when every field was found', async () => {
      vi.mocked(fillApplyFormAction).mockResolvedValue({
        answer: { ats: ATSKindEnum.LEVER, filled: [ApplyFormFieldEnum.FULL_NAME], missing: [] },
        error: null
      });
      renderWithProviders(<ApplyPanel vacancyId={7} phone={false} apply={AUTOFILL} application={null} />);

      await userEvent.click(screen.getByRole('button', { name: 'Fill in the form' }));

      expect(await screen.findByText('Filled in: name')).toBeDefined();
      expect(screen.queryByText(/Not found in the form/)).toBeNull();
    });

    it('tells why the form was not filled in', async () => {
      vi.mocked(fillApplyFormAction).mockResolvedValue({ answer: null, error: ApplyFormErrorEnum.FORM_NOT_FOUND });
      renderWithProviders(<ApplyPanel vacancyId={7} phone={false} apply={AUTOFILL} application={null} />);

      await userEvent.click(screen.getByRole('button', { name: 'Fill in the form' }));

      expect(await screen.findByText('The form was not filled in')).toBeDefined();
      expect(screen.getByText(/The form did not appear — the position may be closed/)).toBeDefined();
    });

    it('is off for a resume version without contacts', async () => {
      renderWithProviders(<ApplyPanel vacancyId={7} phone={false} apply={AUTOFILL} application={null} />);

      await userEvent.click(screen.getByRole('radio', { name: 'lead' }));

      expect(screen.getByRole('button', { name: 'Fill in the form' }).hasAttribute('disabled')).toBe(true);
    });
  });
});
