import { afterEach, describe, expect, it, vi } from 'vitest';

import type { IUIState } from '@job-agent/shared';

import { VacancyList } from '@/components/vacancies/vacancy-list';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { isPhone } from '@/server/device';
import { RememberedAddress } from '@/ui-state/remembered-address';

import VacanciesPage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../../../test/next-intl-server.mock'));
vi.mock('@/server/device', () => ({ isPhone: vi.fn() }));
vi.mock('@/server/api/vacancies.a-p-i', () => ({ vacanciesAPI: { list: vi.fn(), filterOptions: vi.fn() } }));
vi.mock('@/server/api/ui-state.a-p-i', () => ({ uiStateAPI: { find: vi.fn() } }));

const LIST = { total: 3, page: 1, pageSize: 25, vacancies: [] };
const OPTIONS = { sources: [], countries: [], cities: [] };
const NOTHING: IUIState = { color_scheme: 'auto', filters_open: {}, searches: {} } as IUIState;

/**
 * Render the page for an address of a device, with what the web remembered
 *
 * @param {Record<string, string>} query
 * @param {boolean} phone
 * @param {Partial<IUIState>} [state]
 *
 * @returns {Promise<React.JSX.Element>}
 */
async function renderPage(query: Record<string, string>, phone: boolean, state: Partial<IUIState> = {}): Promise<React.JSX.Element> {
  vi.mocked(vacanciesAPI.list).mockResolvedValue(LIST);
  vi.mocked(vacanciesAPI.filterOptions).mockResolvedValue(OPTIONS);
  vi.mocked(isPhone).mockResolvedValue(phone);
  vi.mocked(uiStateAPI.find).mockResolvedValue({ ...NOTHING, ...state });

  return VacanciesPage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve(query) });
}

/**
 * The props the page gives the client list
 *
 * @param {React.JSX.Element} page
 *
 * @returns {Record<string, unknown>}
 */
function listProps(page: React.JSX.Element): Record<string, unknown> {
  return childProps(page, VacancyList);
}

/**
 * The props of a direct child of the page
 *
 * @param {React.JSX.Element} page
 * @param {unknown} type
 *
 * @returns {Record<string, unknown>}
 */
function childProps(page: React.JSX.Element, type: unknown): Record<string, unknown> {
  const children = (page.props as { children: React.JSX.Element[] }).children;

  return children.find(child => child.type === type)?.props as Record<string, unknown>;
}

describe('VacanciesPage', () => {
  afterEach(() => {
    vi.mocked(vacanciesAPI.list).mockReset();
  });

  it('names the tab after the section', async () => {
    await expect(generateMetadata()).resolves.toEqual({ title: 'Vacancies' });
  });

  it('asks the API with every filter in force, the defaults of the page included', async () => {
    await renderPage({ country: '', q: 'react' }, false);

    const query = vi.mocked(vacanciesAPI.list).mock.calls[0]?.[0];

    expect(query?.has('country')).toBe(false);
    expect(query?.get('q')).toBe('react');
    expect(query?.getAll('stage')).toEqual(['listed', 'extracted']);
    expect(query?.get('since_days')).toBe('3');
  });

  it('hands the list, the filters and the device to the client list', async () => {
    const props = listProps(await renderPage({}, true));

    expect(props).toMatchObject({ list: LIST, options: OPTIONS, phone: true });
    expect(props.search).toMatchObject({ country: ['none', 'IL', 'UA'] });
  });

  it.each([
    ['open on a computer with nothing remembered', false, {}, true],
    ['folded on a phone with nothing remembered', true, {}, false],
    ['as the computer left it', false, { vacancies: { phone: true, desktop: false } }, false],
    ['as the phone left it', true, { vacancies: { phone: true, desktop: false } }, true],
    ['open whatever another list remembers', false, { applications: { desktop: false } }, true]
  ])('starts the filters %s', async (_case, phone, filtersOpen, expected) => {
    expect(listProps(await renderPage({}, phone, { filters_open: filtersOpen })).filtersFold).toEqual({
      panel: 'vacancies',
      device: phone ? 'phone' : 'desktop',
      opened: expected
    });
  });

  it('renders an address without filters with the remembered ones at once, and hands them to the address', async () => {
    const page = await renderPage({}, false, {
      searches: { '/vacancies': 'stage=listed&country=IL&country=UA&page=3' }
    });
    const query = vi.mocked(vacanciesAPI.list).mock.calls[0]?.[0];

    expect(query?.getAll('stage')).toEqual(['listed']);
    expect(query?.getAll('country')).toEqual(['IL', 'UA']);
    expect(query?.get('page')).toBe('3');
    expect(childProps(page, RememberedAddress)).toEqual({ query: 'stage=listed&country=IL&country=UA&page=3' });
  });

  it('shows an address with filters as it is, whatever was remembered', async () => {
    const page = await renderPage({ q: 'react' }, false, { searches: { '/vacancies': 'stage=listed' } });
    const query = vi.mocked(vacanciesAPI.list).mock.calls[0]?.[0];

    expect(query?.get('q')).toBe('react');
    expect(query?.getAll('stage')).toEqual(['listed', 'extracted']);
    expect(childProps(page, RememberedAddress)).toEqual({ query: undefined });
  });

  it('keeps the defaults when the remembered query is the reset one', async () => {
    const page = await renderPage({}, false, { searches: { '/vacancies': '' } });

    expect(vi.mocked(vacanciesAPI.list).mock.calls[0]?.[0].getAll('stage')).toEqual(['listed', 'extracted']);
    expect(childProps(page, RememberedAddress)).toEqual({ query: undefined });
  });
});
