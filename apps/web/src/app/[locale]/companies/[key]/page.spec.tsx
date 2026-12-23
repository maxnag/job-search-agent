import { Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { UIColorSchemeEnum, UIFilterPanelEnum } from '@job-agent/shared';

import { ButtonLink } from '@/components/button-link';
import { CompanyHeader } from '@/components/companies/company-header';
import { VacancyList } from '@/components/vacancies/vacancy-list';
import { companiesAPI } from '@/server/api/companies.a-p-i';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { isPhone } from '@/server/device';

import CompanyPage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../../../test/next-intl-server.mock'));
vi.mock('@/server/device', () => ({ isPhone: vi.fn() }));
vi.mock('@/server/api/companies.a-p-i', () => ({ companiesAPI: { get: vi.fn() } }));
vi.mock('@/server/api/vacancies.a-p-i', () => ({ vacanciesAPI: { list: vi.fn(), filterOptions: vi.fn() } }));
vi.mock('@/server/api/ui-state.a-p-i', () => ({ uiStateAPI: { find: vi.fn() } }));

const COMPANY = {
  companyKey: 'acme',
  name: 'Acme',
  vacancies: 3,
  closed: 1,
  fit: 1,
  almost: 0,
  interested: 0,
  applied: 0,
  countries: ['IL'],
  sources: [{ sourceId: 3, name: 'Acme' }],
  lastSeenAt: '2026-11-28T06:00:00.000Z',
  isViewed: false
};

/**
 * Render the page of a key with a query
 *
 * @param {string} key
 * @param {Record<string, string>} [query]
 *
 * @returns {Promise<React.JSX.Element>}
 */
async function renderPage(key: string, query: Record<string, string> = {}): Promise<React.JSX.Element> {
  return CompanyPage({ params: Promise.resolve({ locale: 'en', key }), searchParams: Promise.resolve(query) });
}

describe('CompanyPage', () => {
  it('names the tab after the company, and after the section for an unknown one', async () => {
    vi.mocked(companiesAPI.get).mockResolvedValueOnce(COMPANY);
    vi.mocked(companiesAPI.get).mockResolvedValueOnce(undefined);

    await expect(generateMetadata({ params: Promise.resolve({ locale: 'en', key: 'acme' }) } as never)).resolves.toEqual({ title: 'Acme' });
    await expect(generateMetadata({ params: Promise.resolve({ locale: 'en', key: 'nobody' }) } as never)).resolves.toEqual({
      title: 'Companies'
    });
  });

  it('asks the API for the decoded key, which Next gives still encoded', async () => {
    vi.mocked(companiesAPI.get)
      .mockClear()
      .mockResolvedValue({ ...COMPANY, companyKey: 'global e', name: 'Global-e' });

    await expect(generateMetadata({ params: Promise.resolve({ locale: 'en', key: 'global%20e' }) } as never)).resolves.toEqual({
      title: 'Global-e'
    });
    await renderPage('global%20e');

    expect(vi.mocked(companiesAPI.get).mock.calls).toEqual([['global e'], ['global e']]);
  });

  it('answers 404 for a key of a broken encoding without asking the API', async () => {
    vi.mocked(companiesAPI.get).mockClear();

    await expect(generateMetadata({ params: Promise.resolve({ locale: 'en', key: '%E0%A4%A' }) } as never)).resolves.toEqual({
      title: 'Companies'
    });
    await expect(renderPage('%E0%A4%A')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
    expect(companiesAPI.get).not.toHaveBeenCalled();
  });

  it('answers 404 for a key no vacancy has, before anything is sent', async () => {
    vi.mocked(companiesAPI.get).mockResolvedValue(undefined);

    await expect(renderPage('nobody')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
  });

  it('gives the head the company and leads back to the list of companies it was opened from', async () => {
    vi.mocked(companiesAPI.get).mockResolvedValue(COMPANY);

    const page = await renderPage('acme', { from: 'matched=false', verdict: 'fit' });
    const children = (page.props as { children: React.JSX.Element[] }).children;
    const back = children.find(child => child.type === ButtonLink) as React.JSX.Element;
    const head = children.find(child => child.type === CompanyHeader);

    expect((back.props as { href: string }).href).toBe('/companies?matched=false');
    expect((head?.props as { company: typeof COMPANY }).company).toBe(COMPANY);
  });

  /**
   * Render the streamed list of a company page at this address, and give the query it sent to the API
   *
   * @param {Record<string, string>} search
   *
   * @returns {Promise<{ list: React.JSX.Element; query: URLSearchParams | undefined }>}
   */
  async function streamList(search: Record<string, string>): Promise<{ list: React.JSX.Element; query: URLSearchParams | undefined }> {
    vi.mocked(companiesAPI.get).mockResolvedValue(COMPANY);
    vi.mocked(vacanciesAPI.list).mockClear().mockResolvedValue({ total: 0, page: 1, pageSize: 25, vacancies: [] });
    vi.mocked(vacanciesAPI.filterOptions).mockResolvedValue({ sources: [], countries: [], cities: [] });
    vi.mocked(isPhone).mockResolvedValue(false);
    vi.mocked(uiStateAPI.find).mockResolvedValue({
      color_scheme: UIColorSchemeEnum.AUTO,
      filters_open: { [UIFilterPanelEnum.COMPANY]: { desktop: false } },
      searches: {}
    });

    const page = await renderPage('acme', search);
    const boundary = (page.props as { children: React.JSX.Element[] }).children.find(child => child.type === Suspense) as React.JSX.Element;
    const streamed = (boundary.props as { children: React.JSX.Element }).children;
    const list = await (streamed.type as (props: unknown) => Promise<React.JSX.Element>)(streamed.props);

    return { list, query: vi.mocked(vacanciesAPI.list).mock.calls[0]?.[0] };
  }

  it('streams the vacancies of the company in the countries of the search, the address adding its filters, the fold as remembered', async () => {
    const { list, query } = await streamList({ verdict: 'fit' });

    expect(list.type).toBe(VacancyList);
    expect(list.props).toMatchObject({ companyKey: 'acme', filtersFold: { panel: 'company', device: 'desktop', opened: false } });
    expect(query?.get('company_key')).toBe('acme');
    expect(query?.getAll('verdict')).toEqual(['fit']);
    expect(query?.getAll('country')).toEqual(['none', 'IL', 'UA']);
    expect(query?.has('stage')).toBe(false);
  });

  it('streams every country of the company once the address clears the countries', async () => {
    const { query } = await streamList({ country: '' });

    expect(query?.has('country')).toBe(false);
  });
});
