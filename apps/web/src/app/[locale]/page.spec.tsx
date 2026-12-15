import { describe, expect, it, vi } from 'vitest';

import { UIColorSchemeEnum } from '@job-agent/shared';

import { AttentionList } from '@/components/dashboard/attention-list';
import { PeriodSwitch } from '@/components/dashboard/period-switch';
import { StatTile } from '@/components/dashboard/stat-tile';
import { dashboardAPI } from '@/server/api/dashboard.a-p-i';
import { mailRepliesAPI } from '@/server/api/mail-replies.a-p-i';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';
import { vacanciesAPI } from '@/server/api/vacancies.a-p-i';
import type { DashboardType } from '@/server/schemas/dashboard.schema';
import type { VacancyListType } from '@/server/schemas/vacancy-list.schema';

import HomePage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../test/next-intl-server.mock'));
vi.mock('@/server/api/dashboard.a-p-i', () => ({ dashboardAPI: { get: vi.fn() } }));
vi.mock('@/server/api/vacancies.a-p-i', () => ({ vacanciesAPI: { list: vi.fn() } }));
vi.mock('@/server/api/mail-replies.a-p-i', () => ({ mailRepliesAPI: { count: vi.fn() } }));
vi.mock('@/server/api/ui-state.a-p-i', () => ({ uiStateAPI: { find: vi.fn() } }));

const COUNTS = { sent: 47, answered: 3, rejected: 2, interviews: 1, offers: 0 };

const DASHBOARD = {
  days: 30,
  bucket: 'day',
  applications: COUNTS,
  previousApplications: { ...COUNTS, sent: 84 },
  vacancies: { found: 589, matched: 88 },
  previousVacancies: { found: 1840, matched: 183 },
  applicationStatuses: { statuses: [], silent: 4, total: 0, answered: 0 },
  funnel: [],
  activity: [],
  stoppedSources: 1
} as unknown as DashboardType;

/**
 * Every element of a tree, depth first; an async server component in it is rendered too
 *
 * @param {React.ReactNode} node
 *
 * @returns {Promise<React.JSX.Element[]>}
 */
async function elements(node: React.ReactNode): Promise<React.JSX.Element[]> {
  if (!node || typeof node !== 'object' || !('props' in node)) {
    return [];
  }

  const element = node as React.JSX.Element;
  const props = element.props as { children?: React.ReactNode; days?: number };
  const rendered =
    typeof element.type === 'function' && (element.type as { name: string }).name === 'DashboardView'
      ? [await (element.type as (props: unknown) => Promise<React.JSX.Element>)(props)]
      : [props.children ?? []].flat();
  const nested = await Promise.all(rendered.map(async child => elements(child as React.ReactNode)));

  return [element, ...nested.flat()];
}

describe('HomePage', () => {
  it('names the tab after the page', async () => {
    await expect(generateMetadata()).resolves.toEqual({ title: 'Overview' });
  });

  it('reads the period of the address, the summary of the owner’s countries and what waits for the owner', async () => {
    vi.mocked(uiStateAPI.find).mockResolvedValue({ color_scheme: UIColorSchemeEnum.AUTO, filters_open: {}, searches: {} });
    vi.mocked(dashboardAPI.get).mockResolvedValue(DASHBOARD);
    vi.mocked(vacanciesAPI.list).mockResolvedValue({ total: 5 } as VacancyListType);
    vi.mocked(mailRepliesAPI.count).mockResolvedValue({ total: 2 });

    const tree = await elements(
      await HomePage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve({ days: '30' }) })
    );

    expect(tree.find(element => element.type === PeriodSwitch)?.props).toEqual({ days: 30 });
    expect(vi.mocked(dashboardAPI.get)).toHaveBeenCalledWith(30, ['none', 'IL', 'UA']);
    expect(vi.mocked(vacanciesAPI.list).mock.calls[0]?.[0].get('viewed')).toBe('false');
    expect(tree.filter(element => element.type === StatTile).map(element => element.props as { label: string; value: number })).toEqual([
      expect.objectContaining({ label: 'CVs sent', value: 47, previous: 84 }),
      expect.objectContaining({ label: 'Answered', value: 3 }),
      expect.objectContaining({ label: 'Rejected', value: 2, riseIsBad: true }),
      expect.objectContaining({ label: 'Interviews', value: 1 }),
      expect.objectContaining({ label: 'Offers', value: 0 }),
      { label: 'Silent over 14 days', value: 4 },
      expect.objectContaining({ label: 'New vacancies', value: 589, previous: 1840 }),
      expect.objectContaining({ label: 'Fit or almost', value: 88, previous: 183 })
    ]);
    expect(tree.find(element => element.type === AttentionList)?.props).toEqual({
      counts: { unviewed: 5, unmatchedMail: 2, stoppedSources: 1, silentApplications: 4 }
    });
  });

  it('takes the period the owner left when the address names none', async () => {
    vi.mocked(uiStateAPI.find).mockResolvedValue({ color_scheme: UIColorSchemeEnum.AUTO, filters_open: {}, searches: { '/': 'days=3' } });

    const tree = await elements(await HomePage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve({}) }));

    expect(tree.find(element => element.type === PeriodSwitch)?.props).toEqual({ days: 3 });
  });
});
