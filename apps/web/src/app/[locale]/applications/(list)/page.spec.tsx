import { cookies } from 'next/headers';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApplicationList } from '@/components/applications/application-list';
import { applicationsAPI } from '@/server/api/applications.a-p-i';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import { isPhone } from '@/server/device';

import ApplicationsPage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../../../test/next-intl-server.mock'));
vi.mock('next/headers', () => ({ cookies: vi.fn() }));
vi.mock('@/server/device', () => ({ isPhone: vi.fn() }));
vi.mock('@/server/api/applications.a-p-i', () => ({ applicationsAPI: { list: vi.fn() } }));
vi.mock('@/server/api/vacancies.a-p-i', () => ({ vacanciesAPI: { filterOptions: vi.fn() } }));

const LIST = { total: 3, page: 1, pageSize: 25, applications: [] };
const OPTIONS = { sources: [], countries: ['IL', 'DE'], cities: [] };

/**
 * Render the page for an address of a device, with the cookie of the fold
 *
 * @param {Record<string, string>} query
 * @param {boolean} phone
 * @param {string} [fold]
 *
 * @returns {Promise<React.JSX.Element>}
 */
async function renderPage(query: Record<string, string>, phone: boolean, fold?: string): Promise<React.JSX.Element> {
  vi.mocked(applicationsAPI.list).mockResolvedValue(LIST);
  vi.mocked(vacanciesAPI.filterOptions).mockResolvedValue(OPTIONS);
  vi.mocked(isPhone).mockResolvedValue(phone);
  vi.mocked(cookies).mockResolvedValue({ get: () => (fold === undefined ? undefined : { value: fold }) } as never);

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

  it('names the tab after the section', async () => {
    await expect(generateMetadata()).resolves.toEqual({ title: 'Applications' });
  });

  it('asks the API with every filter in force, the defaults of the page included', async () => {
    await renderPage({ channel: 'none' }, false);

    const query = vi.mocked(applicationsAPI.list).mock.calls[0]?.[0];

    expect(query?.getAll('status')).toEqual(['applied', 'responded', 'interview', 'offer']);
    expect(query?.getAll('country')).toEqual(['IL', 'UA']);
    expect(query?.get('channel')).toBe('none');
  });

  it('hands the list, the filters, the countries of the vacancies and the device to the client list', async () => {
    const props = listProps(await renderPage({}, true));

    expect(props).toMatchObject({ list: LIST, countries: ['IL', 'DE'], phone: true });
    expect(props.search).toMatchObject({ country: ['IL', 'UA'] });
  });

  it.each([
    ['open on a computer with no cookie', false, undefined, true],
    ['folded on a phone with no cookie', true, undefined, false],
    ['as the computer left it — the cookie of the vacancies', false, 'phone:1|desktop:0', false],
    ['as the phone left it', true, 'phone:1|desktop:0', true]
  ])('starts the filters %s', async (_case, phone, fold, expected) => {
    expect(listProps(await renderPage({}, phone, fold)).filtersOpened).toBe(expected);
  });
});
