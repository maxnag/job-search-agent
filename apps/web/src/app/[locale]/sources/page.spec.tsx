import { afterEach, describe, expect, it, vi } from 'vitest';

import { UIColorSchemeEnum } from '@job-agent/shared';

import { SourcesView } from '@/components/sources/sources-view';
import { sourcesAPI } from '@/server/api/sources.a-p-i';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';
import { isPhone } from '@/server/device';

import SourcesPage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../../test/next-intl-server.mock'));
vi.mock('@/server/device', () => ({ isPhone: vi.fn() }));
vi.mock('@/server/api/sources.a-p-i', () => ({ sourcesAPI: { list: vi.fn(), candidates: vi.fn() } }));
vi.mock('@/server/api/ui-state.a-p-i', () => ({ uiStateAPI: { find: vi.fn() } }));

const NOTHING_REMEMBERED = { color_scheme: UIColorSchemeEnum.AUTO, filters_open: {}, searches: {} };

/**
 * Render the page for an address
 *
 * @param {Record<string, string>} query
 *
 * @returns {Promise<React.JSX.Element>}
 */
async function renderPage(query: Record<string, string>): Promise<React.JSX.Element> {
  vi.mocked(sourcesAPI.list).mockResolvedValue([]);
  vi.mocked(sourcesAPI.candidates).mockResolvedValue([]);
  vi.mocked(isPhone).mockResolvedValue(false);
  vi.mocked(uiStateAPI.find).mockResolvedValue(NOTHING_REMEMBERED);

  return SourcesPage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve(query) });
}

/**
 * The props the page gives the client view
 *
 * @param {React.JSX.Element} page
 *
 * @returns {Record<string, unknown>}
 */
function viewProps(page: React.JSX.Element): Record<string, unknown> {
  const children = (page.props as { children: React.JSX.Element[] }).children;

  return children.find(child => child.type === SourcesView)?.props as Record<string, unknown>;
}

describe('SourcesPage', () => {
  afterEach(() => {
    vi.mocked(sourcesAPI.list).mockReset();
    vi.mocked(sourcesAPI.candidates).mockReset();
  });

  it('names the tab after the section', async () => {
    await expect(generateMetadata()).resolves.toEqual({ title: 'Sources' });
  });

  it('reads only the switched-on sources, counted in the default countries, on the first tab', async () => {
    const props = viewProps(await renderPage({}));
    const query = vi.mocked(sourcesAPI.list).mock.calls[0]?.[0];

    expect(query?.get('active')).toBe('true');
    expect(query?.getAll('country')).toEqual(['none', 'IL', 'UA']);
    expect(sourcesAPI.candidates).not.toHaveBeenCalled();
    expect(props.search).toMatchObject({ tab: 'sources', active: true });
  });

  it('reads only the proposed candidates on the tab of candidates', async () => {
    const props = viewProps(await renderPage({ tab: 'candidates' }));

    expect(sourcesAPI.list).not.toHaveBeenCalled();
    expect(vi.mocked(sourcesAPI.candidates).mock.calls[0]?.[0].get('status')).toBe('proposed');
    expect(props.search).toMatchObject({ tab: 'candidates', candidateStatus: 'proposed' });
  });

  it('reads every source and candidate when the address clears the filters', async () => {
    await renderPage({ tab: 'candidates', candidate_status: '' });

    expect(vi.mocked(sourcesAPI.candidates).mock.calls[0]?.[0].has('status')).toBe(false);
  });
});
