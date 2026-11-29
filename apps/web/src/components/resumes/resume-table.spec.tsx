import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '../../../test/render';
import { ResumeTable } from './resume-table';

describe('ResumeTable', () => {
  it('shows each version, its file opening the PDF in a new tab and the current one marked', () => {
    renderWithProviders(
      <ResumeTable
        versions={[
          {
            resumeId: 9,
            profile: 'developer',
            fileName: 'cv.pdf',
            uploadedAt: '2026-11-28T07:00:00.000Z',
            isCurrent: true,
            experienceYears: 12.5,
            model: 'claude-haiku-5-5',
            hasContacts: true
          },
          {
            resumeId: 4,
            profile: 'developer',
            fileName: 'cv-old.pdf',
            uploadedAt: '2026-11-23T09:00:00.000Z',
            isCurrent: false,
            experienceYears: null,
            model: 'claude-haiku-5-5',
            hasContacts: true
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
    renderWithProviders(<ResumeTable versions={[]} />);

    expect(screen.getByText('No resume uploaded yet')).toBeDefined();
  });
});
