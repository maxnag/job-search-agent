import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../../test/render';
import { CompanyHeader } from './company-header';

vi.mock('next-intl/server', () => import('../../../test/next-intl-server.mock'));

const COMPANY = {
  companyKey: 'acme',
  name: 'Acme',
  vacancies: 12,
  closed: 4,
  fit: 2,
  almost: 3,
  interested: 1,
  applied: 0,
  countries: ['IL', 'UA'],
  sources: [{ sourceId: 3, name: 'Acme board' }],
  lastSeenAt: '2026-11-28T06:00:00.000Z',
  isViewed: false
};

describe('CompanyHeader', () => {
  it('shows the name, the counts, the countries and the sources leading to their vacancies', async () => {
    renderWithProviders(await CompanyHeader({ company: COMPANY }));

    expect(screen.getByRole('heading', { level: 2, name: 'Acme' })).toBeDefined();
    expect(screen.getByText('12 open vacancies')).toBeDefined();
    expect(screen.getByText('4 closed')).toBeDefined();
    expect(screen.getByText('Fit: 2')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Acme board' }).getAttribute('href')).toMatch(/^\/en\/vacancies\?.*source_id=3/);
  });

  it('says nothing of closed vacancies when there are none', async () => {
    renderWithProviders(await CompanyHeader({ company: { ...COMPANY, closed: 0 } }));

    expect(screen.queryByText(/closed/)).toBeNull();
  });
});
