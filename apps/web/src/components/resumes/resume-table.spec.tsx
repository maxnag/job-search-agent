import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseResumeSearch } from '@/resumes/resume-search.helper';

import { renderWithProviders } from '../../../test/render';
import { ResumeTable } from './resume-table';

const replace = vi.fn();

vi.mock('@/i18n/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  useRouter: () => ({ replace }),
  usePathname: () => '/resumes'
}));
vi.mock('@/ui-state/ui-state.actions', () => ({
  rememberSearchAction: vi.fn(async () => Promise.resolve()),
  rememberFiltersOpenAction: vi.fn(async () => Promise.resolve())
}));

vi.mock('@/app/[locale]/actions', () => ({ markViewedAction: vi.fn(async () => Promise.resolve()) }));

describe('ResumeTable', () => {
  afterEach(() => {
    replace.mockReset();
  });

  it('sorts by id through the address and goes back to the default order', async () => {
    const { unmount } = renderWithProviders(<ResumeTable versions={[]} search={parseResumeSearch({})} />);

    await userEvent.click(screen.getByText('ID'));
    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/resumes?sort=id', { scroll: false }));
    unmount();

    renderWithProviders(<ResumeTable versions={[]} search={parseResumeSearch({ sort: 'uploadedAt', order: 'asc' })} />);
    await userEvent.click(screen.getByText('Uploaded'));
    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/resumes', { scroll: false }));
  });

  it('shows each version, its file opening the PDF in a new tab and the current one marked', () => {
    renderWithProviders(
      <ResumeTable
        search={parseResumeSearch({})}
        versions={[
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
          },
          {
            resumeId: 4,
            profile: 'developer',
            fileName: 'cv-old.pdf',
            uploadedAt: '2026-11-23T09:00:00.000Z',
            isCurrent: false,
            experienceYears: null,
            model: 'claude-haiku-5-5',
            hasContacts: true,
            isViewed: false
          }
        ]}
      />
    );

    const current = screen.getByRole('link', { name: 'cv.pdf' });
    const older = screen.getByRole('link', { name: 'cv-old.pdf' }).closest('tr') as HTMLElement;

    expect(current.getAttribute('href')).toBe('/api/resume-files/9');
    expect(current.getAttribute('target')).toBe('_blank');
    expect(within(current.closest('tr') as HTMLElement).getByText('Current')).toBeDefined();
    expect(within(older).queryByText('Current')).toBeNull();
    expect(within(older).getByText('—')).toBeDefined();
  });

  it('says there is no version yet', () => {
    renderWithProviders(<ResumeTable versions={[]} search={parseResumeSearch({})} />);

    expect(screen.getByText('No resume uploaded yet')).toBeDefined();
  });
});
