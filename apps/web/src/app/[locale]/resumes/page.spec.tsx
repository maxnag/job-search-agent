import { describe, expect, it, vi } from 'vitest';

import { ResumeSortEnum, SortOrderEnum, UIColorSchemeEnum } from '@job-agent/shared';

import { ResumeTable } from '@/components/resumes/resume-table';
import { ResumeUploadForm } from '@/components/resumes/resume-upload-form';
import { resumesAPI } from '@/server/api/resumes.a-p-i';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';
import { isPhone } from '@/server/device';

import ResumesPage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../../test/next-intl-server.mock'));
vi.mock('@/server/device', () => ({ isPhone: vi.fn() }));
vi.mock('@/server/api/resumes.a-p-i', () => ({ resumesAPI: { list: vi.fn(), profiles: vi.fn() } }));
vi.mock('@/server/api/ui-state.a-p-i', () => ({ uiStateAPI: { find: vi.fn() } }));

const NOTHING_REMEMBERED = { color_scheme: UIColorSchemeEnum.AUTO, filters_open: {}, searches: {} };

/**
 * Every element of a tree, depth first
 *
 * @param {React.ReactNode} node
 *
 * @returns {React.JSX.Element[]}
 */
function elements(node: React.ReactNode): React.JSX.Element[] {
  if (!node || typeof node !== 'object' || !('props' in node)) {
    return [];
  }

  const element = node as React.JSX.Element;
  const children = (element.props as { children?: React.ReactNode }).children;

  return [element, ...[children ?? []].flat().flatMap(child => elements(child as React.ReactNode))];
}

describe('ResumesPage', () => {
  it('names the tab after the section', async () => {
    await expect(generateMetadata()).resolves.toEqual({ title: 'Resumes' });
  });

  it('gives the upload the profiles and the device, the table the versions', async () => {
    const versions = [
      {
        resumeId: 9,
        profile: 'developer',
        fileName: 'cv.pdf',
        uploadedAt: '2026-11-28T07:00:00.000Z',
        isCurrent: true,
        experienceYears: 12.5,
        model: 'claude-haiku-5-5',
        hasContacts: true,
        isViewed: false
      }
    ];

    vi.mocked(resumesAPI.list).mockResolvedValue(versions);
    vi.mocked(resumesAPI.profiles).mockResolvedValue(['developer']);
    vi.mocked(isPhone).mockResolvedValue(true);
    vi.mocked(uiStateAPI.find).mockResolvedValue(NOTHING_REMEMBERED);

    const tree = elements(
      await ResumesPage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve({ sort: 'id', order: 'asc' }) })
    );

    expect(tree.find(element => element.type === ResumeUploadForm)?.props).toEqual({ profiles: ['developer'], phone: true });
    expect(tree.find(element => element.type === ResumeTable)?.props).toEqual({
      versions,
      search: { sort: ResumeSortEnum.ID, order: SortOrderEnum.ASC }
    });
    expect(vi.mocked(resumesAPI.list).mock.calls[0]?.[0].toString()).toBe('sort=id&order=asc');
  });
});
