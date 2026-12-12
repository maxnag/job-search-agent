import { afterEach, describe, expect, it, vi } from 'vitest';

import { UIColorSchemeEnum } from '@job-agent/shared';

import { CompanyList } from '@/components/companies/company-list';
import { companiesAPI } from '@/server/api/companies.a-p-i';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { isPhone } from '@/server/device';

import CompaniesPage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../../../test/next-intl-server.mock'));
vi.mock('@/server/device', () => ({ isPhone: vi.fn() }));
vi.mock('@/server/api/companies.a-p-i', () => ({ companiesAPI: { list: vi.fn() } }));
vi.mock('@/server/api/vacancies.a-p-i', () => ({ vacanciesAPI: { filterOptions: vi.fn() } }));
vi.mock('@/server/api/ui-state.a-p-i', () => ({ uiStateAPI: { find: vi.fn() } }));

const NOTHING_REMEMBERED = { color_scheme: UIColorSchemeEnum.AUTO, filters_open: {}, searches: {} };

const LIST = { total: 2, page: 1, pageSize: 25, companies: [] };
const OPTIONS = { sources: [], countries: ['IL', 'GB'], cities: [] };

/**
 * Render the page for an address
 *
 * @param {Record<string, string>} query
 *
 * @returns {Promise<React.JSX.Element>}
 */
async function renderPage(query: Record<string, string>): Promise<React.JSX.Element> {
  vi.mocked(companiesAPI.list).mockResolvedValue(LIST);
  vi.mocked(vacanciesAPI.filterOptions).mockResolvedValue(OPTIONS);
  vi.mocked(isPhone).mockResolvedValue(false);
  vi.mocked(uiStateAPI.find).mockResolvedValue(NOTHING_REMEMBERED);

  return CompaniesPage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve(query) });
}

/**
 * The props the page gives the client list
 *
 * @param {React.JSX.Element} page
 *
 * @returns {Record<string, unknown>}
 */
function listProps(page: React.JSX.Element): Record<string, unknown> {
  const children = (page.props as { children: React.JSX.Element[] }).children;

  return children.find(child => child.type === CompanyList)?.props as Record<string, unknown>;
}

describe('CompaniesPage', () => {
  afterEach(() => {
    vi.mocked(companiesAPI.list).mockReset();
  });

  it('names the tab after the section', async () => {
    await expect(generateMetadata()).resolves.toEqual({ title: 'Companies' });
  });

  it('asks the API for the fitting companies of the default countries when the address names no filter', async () => {
    await renderPage({});

    const query = vi.mocked(companiesAPI.list).mock.calls[0]?.[0];

    expect(query?.get('matched')).toBe('true');
    expect(query?.getAll('country')).toEqual(['none', 'IL', 'UA']);
    expect(query?.get('sort')).toBe('matched');
  });

  it('asks for every company and country when the address clears them', async () => {
    await renderPage({ matched: 'false', country: '' });

    const query = vi.mocked(companiesAPI.list).mock.calls[0]?.[0];

    expect(query?.get('matched')).toBe('false');
    expect(query?.has('country')).toBe(false);
  });

  it('hands the page, the filters and the countries to the client list', async () => {
    const props = listProps(await renderPage({ q: 'acme' }));

    expect(props).toMatchObject({ list: LIST, countries: ['IL', 'GB'], phone: false });
    expect(props.search).toMatchObject({ q: 'acme', matched: true });
  });
});
