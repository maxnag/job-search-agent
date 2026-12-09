import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApplicationChannelEnum, ApplicationEventSourceEnum, ApplicationStatusEnum, VacancyStageEnum } from '@job-agent/shared';

import { ButtonLink } from '@/components/button-link';
import { applicationsAPI } from '@/server/api/applications.a-p-i';
import type { ApplicationCardType } from '@/server/schemas/application-card.schema';

import { renderWithProviders } from '../../../../../test/render';
import ApplicationPage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../../../test/next-intl-server.mock'));
vi.mock('@/server/api/applications.a-p-i', () => ({ applicationsAPI: { get: vi.fn() } }));
vi.mock('@/app/[locale]/applications/actions', () => ({ addEventAction: vi.fn(), setChannelAction: vi.fn() }));

const CARD: ApplicationCardType = {
  applicationId: 12,
  status: ApplicationStatusEnum.INTERVIEW,
  channel: ApplicationChannelEnum.LINKEDIN,
  appliedAt: '2026-11-20T09:00:00.000Z',
  statusAt: '2026-11-25',
  isViewed: false,
  vacancy: {
    vacancyId: 7,
    title: 'Backend Developer',
    company: 'Northwind',
    companyKey: 'northwind',
    city: 'Haifa',
    country: 'IL',
    stage: VacancyStageEnum.CLOSED,
    applyURL: 'https://boards.example.com/northwind/7'
  },
  resume: { resumeId: 5, profile: 'developer', fileName: 'cv.pdf' },
  events: [
    {
      applicationEventId: 1,
      status: ApplicationStatusEnum.APPLIED,
      at: '2026-11-20',
      note: null,
      source: ApplicationEventSourceEnum.WEB,
      jobMailMessageId: null
    }
  ]
};

/**
 * Props of the page for an id and a query of the address
 *
 * @param {string} id
 * @param {Record<string, string>} [query]
 *
 * @returns {PageProps<'/[locale]/applications/[id]'>}
 */
function propsFor(id: string, query: Record<string, string> = {}): PageProps<'/[locale]/applications/[id]'> {
  return { params: Promise.resolve({ locale: 'en', id }), searchParams: Promise.resolve(query) };
}

/**
 * The address of the link back to the list
 *
 * @param {React.JSX.Element} page
 *
 * @returns {string | undefined}
 */
function backLink(page: React.JSX.Element): string | undefined {
  const children = (page.props as { children: React.JSX.Element[] }).children;

  return (children.find(child => child.type === ButtonLink)?.props as { href?: string } | undefined)?.href;
}

describe('ApplicationPage', () => {
  afterEach(() => {
    vi.mocked(applicationsAPI.get).mockReset();
  });

  it('names the tab after the vacancy of the application', async () => {
    vi.mocked(applicationsAPI.get).mockResolvedValue(CARD);

    await expect(generateMetadata(propsFor('12'))).resolves.toEqual({ title: 'Application · Backend Developer · Northwind' });
  });

  it.each([
    ['an unknown application', '12', undefined],
    ['an id that is no number', 'twelve', CARD],
    ['an API that fails', '12', 'fail']
  ])('names the tab "Application" for %s', async (_case, id, answer) => {
    if (answer === 'fail') {
      vi.mocked(applicationsAPI.get).mockRejectedValue(new Error('down'));
    } else {
      vi.mocked(applicationsAPI.get).mockResolvedValue(answer as ApplicationCardType | undefined);
    }

    await expect(generateMetadata(propsFor(id))).resolves.toEqual({ title: 'Application' });
  });

  it('shows the vacancy, its status, the links, the channel, the resume and the history', async () => {
    vi.mocked(applicationsAPI.get).mockResolvedValue(CARD);

    renderWithProviders(await ApplicationPage(propsFor('12')));

    expect(applicationsAPI.get).toHaveBeenCalledWith(12);
    expect(screen.getByRole('heading', { level: 2, name: 'Backend Developer' })).toBeDefined();
    expect(screen.getAllByText('Interview').length).toBeGreaterThan(0);
    expect(screen.getByText('· IL, Haifa')).toBeDefined();
    expect(screen.getByText('Closed')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Northwind' }).getAttribute('href')).toBe('/en/companies/northwind');
    expect(screen.getByRole('link', { name: 'Vacancy card' }).getAttribute('href')).toBe('/en/vacancies/7');
    expect(screen.getByRole('link', { name: /Open the vacancy page/ }).getAttribute('href')).toBe(CARD.vacancy.applyURL);
    expect(screen.getByRole('link', { name: /developer · cv\.pdf/ }).getAttribute('href')).toBe('/api/resume-files/5');
    expect(screen.getByRole<HTMLInputElement>('combobox', { name: 'Channel' }).value).toBe('LinkedIn');
    expect(screen.getByRole('heading', { name: 'History' })).toBeDefined();
  });

  it('says no profile fitted when the application has no resume', async () => {
    vi.mocked(applicationsAPI.get).mockResolvedValue({ ...CARD, resume: null });

    renderWithProviders(await ApplicationPage(propsFor('12')));

    expect(screen.getByText('No profile fitted when it was sent')).toBeDefined();
  });

  it.each([
    ['the plain list without filters', {}, '/applications'],
    ['the list with the filters it came from', { from: 'country=&page=2' }, '/applications?country=&page=2'],
    ['only the filters the list knows', { from: 'page=2&next=https://example.com' }, '/applications?page=2']
  ])('links back to %s', async (_case, query, expected) => {
    vi.mocked(applicationsAPI.get).mockResolvedValue(CARD);

    expect(backLink(await ApplicationPage(propsFor('12', query)))).toBe(expected);
  });

  it.each([
    ['an application the API does not have', '12'],
    ['an id that is no number', '12abc'],
    ['an id of zero', '0']
  ])('answers "not found" for %s', async (_case, id) => {
    vi.mocked(applicationsAPI.get).mockResolvedValue(undefined);

    await expect(ApplicationPage(propsFor(id))).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
  });
});
