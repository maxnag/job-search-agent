import { describe, expect, it, vi } from 'vitest';

import { ResumeTable } from '@/components/resumes/resume-table';
import { ResumeUploadForm } from '@/components/resumes/resume-upload-form';
import { resumesAPI } from '@/server/api/resumes.a-p-i';
import { isPhone } from '@/server/device';

import ResumesPage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => import('../../../../test/next-intl-server.mock'));
vi.mock('@/server/device', () => ({ isPhone: vi.fn() }));
vi.mock('@/server/api/resumes.a-p-i', () => ({ resumesAPI: { list: vi.fn(), profiles: vi.fn() } }));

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
        hasContacts: true
      }
    ];

    vi.mocked(resumesAPI.list).mockResolvedValue(versions);
    vi.mocked(resumesAPI.profiles).mockResolvedValue(['developer']);
    vi.mocked(isPhone).mockResolvedValue(true);

    const tree = elements(await ResumesPage());

    expect(tree.find(element => element.type === ResumeUploadForm)?.props).toEqual({ profiles: ['developer'], phone: true });
    expect(tree.find(element => element.type === ResumeTable)?.props).toEqual({ versions });
  });
});
