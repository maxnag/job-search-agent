import { afterEach, describe, expect, it, vi } from 'vitest';

import { SourcesView } from '@/components/sources/sources-view';
import { getSourceCandidates, getSources } from '@/server/a-p-i-client';
import { isPhone } from '@/server/device';

import SourcesPage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../../test/next-intl-server.mock'));
vi.mock('@/server/device', () => ({ isPhone: vi.fn() }));
vi.mock('@/server/a-p-i-client', () => ({ getSources: vi.fn(), getSourceCandidates: vi.fn() }));

/**
 * Render the page for an address
 *
 * @param {Record<string, string>} query
 *
 * @returns {Promise<React.JSX.Element>}
 */
async function renderPage(query: Record<string, string>): Promise<React.JSX.Element> {
  vi.mocked(getSources).mockResolvedValue([]);
  vi.mocked(getSourceCandidates).mockResolvedValue([]);
  vi.mocked(isPhone).mockResolvedValue(false);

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
    vi.mocked(getSources).mockReset();
    vi.mocked(getSourceCandidates).mockReset();
  });

  it('names the tab after the section', async () => {
    await expect(generateMetadata()).resolves.toEqual({ title: 'Sources' });
  });

  it('reads only the switched-on sources, counted in the default countries, on the first tab', async () => {
    const props = viewProps(await renderPage({}));
    const query = vi.mocked(getSources).mock.calls[0]?.[0];

    expect(query?.get('active')).toBe('true');
    expect(query?.getAll('country')).toEqual(['IL', 'UA']);
    expect(getSourceCandidates).not.toHaveBeenCalled();
    expect(props.search).toMatchObject({ tab: 'sources', active: true });
  });

  it('reads only the proposed candidates on the tab of candidates', async () => {
    const props = viewProps(await renderPage({ tab: 'candidates' }));

    expect(getSources).not.toHaveBeenCalled();
    expect(vi.mocked(getSourceCandidates).mock.calls[0]?.[0].get('status')).toBe('proposed');
    expect(props.search).toMatchObject({ tab: 'candidates', candidateStatus: 'proposed' });
  });

  it('reads every source and candidate when the address clears the filters', async () => {
    await renderPage({ tab: 'candidates', candidateStatus: '' });

    expect(vi.mocked(getSourceCandidates).mock.calls[0]?.[0].has('status')).toBe(false);
  });
});
