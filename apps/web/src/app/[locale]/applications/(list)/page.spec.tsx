import { afterEach, describe, expect, it, vi } from 'vitest';

import { type IUIState, UIColorSchemeEnum } from '@job-agent/shared';

import { ApplicationList } from '@/components/applications/application-list';
import { ApplicationTabs } from '@/components/applications/application-tabs';
import { applicationsAPI } from '@/server/api/applications.a-p-i';
import { mailRepliesAPI } from '@/server/api/mail-replies.a-p-i';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { isPhone } from '@/server/device';

import ApplicationsPage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../../../test/next-intl-server.mock'));
vi.mock('@/server/device', () => ({ isPhone: vi.fn() }));
vi.mock('@/server/api/applications.a-p-i', () => ({ applicationsAPI: { list: vi.fn() } }));
vi.mock('@/server/api/vacancies.a-p-i', () => ({ vacanciesAPI: { filterOptions: vi.fn() } }));
vi.mock('@/server/api/mail-replies.a-p-i', () => ({ mailRepliesAPI: { count: vi.fn() } }));
vi.mock('@/server/api/ui-state.a-p-i', () => ({ uiStateAPI: { find: vi.fn() } }));

const LIST = { total: 3, page: 1, pageSize: 25, applications: [] };
const OPTIONS = { sources: [], countries: ['IL', 'DE'], cities: [] };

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
  vi.mocked(applicationsAPI.list).mockResolvedValue(LIST);
  vi.mocked(vacanciesAPI.filterOptions).mockResolvedValue(OPTIONS);
  vi.mocked(mailRepliesAPI.count).mockResolvedValue({ total: 2 });
  vi.mocked(isPhone).mockResolvedValue(phone);
  vi.mocked(uiStateAPI.find).mockResolvedValue({ color_scheme: UIColorSchemeEnum.AUTO, filters_open: {}, searches: {}, ...state });

  return ApplicationsPage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve(query) });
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

  return children.find(child => child.type === ApplicationList)?.props as Record<string, unknown>;
}

describe('ApplicationsPage', () => {
  afterEach(() => {
    vi.mocked(applicationsAPI.list).mockReset();
  });

  it('shows the tabs with the applications shown and the number of the replies waiting', async () => {
    const page = await renderPage({}, false);
    const children = (page.props as { children: React.JSX.Element[] }).children;

    expect(children.find(child => child.type === ApplicationTabs)?.props).toEqual({ active: 'applications', mailTotal: 2 });
  });

  it('names the tab after the section', async () => {
    await expect(generateMetadata()).resolves.toEqual({ title: 'Applications' });
  });

  it('asks the API with every filter in force, the defaults of the page included', async () => {
    await renderPage({ channel: 'none' }, false);

    const query = vi.mocked(applicationsAPI.list).mock.calls[0]?.[0];

    expect(query?.getAll('status')).toEqual(['applied', 'responded', 'interview', 'offer']);
    expect(query?.getAll('country')).toEqual(['none', 'IL', 'UA']);
    expect(query?.get('channel')).toBe('none');
  });

  it('hands the list, the filters, the countries of the vacancies and the device to the client list', async () => {
    const props = listProps(await renderPage({}, true));

    expect(props).toMatchObject({ list: LIST, countries: ['IL', 'DE'], phone: true });
    expect(props.search).toMatchObject({ country: ['none', 'IL', 'UA'] });
  });

  it.each([
    ['open on a computer with nothing remembered', false, {}, true],
    ['folded on a phone with nothing remembered', true, {}, false],
    ['as the computer left it', false, { applications: { phone: true, desktop: false } }, false],
    ['as the phone left it', true, { applications: { phone: true, desktop: false } }, true],
    ['open whatever another list remembers', false, { vacancies: { desktop: false } }, true]
  ])('starts the filters %s', async (_case, phone, filtersOpen, expected) => {
    expect(listProps(await renderPage({}, phone, { filters_open: filtersOpen })).filtersFold).toEqual({
      panel: 'applications',
      device: phone ? 'phone' : 'desktop',
      opened: expected
    });
  });

  it('renders an address without filters with the remembered ones of the applications', async () => {
    await renderPage({}, false, { searches: { '/applications': 'status=interview', '/vacancies': 'stage=closed' } });

    expect(vi.mocked(applicationsAPI.list).mock.calls[0]?.[0].getAll('status')).toEqual(['interview']);
  });
});
