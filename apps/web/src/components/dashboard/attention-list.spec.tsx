import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../../test/render';
import { AttentionList } from './attention-list';

vi.mock('next-intl/server', () => import('../../../test/next-intl-server.mock'));

const NOTHING = { unviewed: 0, unmatchedMail: 0, stoppedSources: 0, silentApplications: 0 };

describe('AttentionList', () => {
  it('links each count that waits for the owner to its list', async () => {
    renderWithProviders(await AttentionList({ counts: { unviewed: 4, unmatchedMail: 1, stoppedSources: 2, silentApplications: 3 } }));

    const links = screen.getAllByRole('link').map(link => [link.textContent, link.getAttribute('href')]);

    expect(links).toEqual([
      ['4 fitting vacancies of the last 3 days not opened', '/en/vacancies?viewed=false'],
      ['1 reply is not tied to an application', '/en/applications/mail-replies'],
      ['2 sources are stopped', '/en/sources'],
      [
        '3 applications with no answer for over 14 days',
        '/en/applications?status=applied&status=responded&country=&viewed=true&sort=appliedAt&order=asc'
      ]
    ]);
  });

  it('leaves out a count of zero', async () => {
    renderWithProviders(await AttentionList({ counts: { ...NOTHING, stoppedSources: 1 } }));

    expect(screen.getAllByRole('link').map(link => link.textContent)).toEqual(['1 source is stopped']);
  });

  it('says in one line that nothing waits', async () => {
    renderWithProviders(await AttentionList({ counts: NOTHING }));

    expect(screen.getByText('Nothing waits for you')).toBeDefined();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });
});
