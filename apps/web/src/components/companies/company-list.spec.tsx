import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseCompanySearch } from '@/companies/company-search.helper';
import type { CompanyListType } from '@/server/schemas/company-list.schema';

import { renderWithProviders } from '../../../test/render';
import { CompanyList } from './company-list';

const replace = vi.fn();

vi.mock('@/i18n/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  useRouter: () => ({ replace }),
  usePathname: () => '/companies'
}));
vi.mock('@/ui-state/ui-state.actions', () => ({
  rememberSearchAction: vi.fn(async () => Promise.resolve()),
  rememberFiltersOpenAction: vi.fn(async () => Promise.resolve())
}));

const LIST: CompanyListType = {
  total: 1,
  page: 1,
  pageSize: 25,
  companies: [
    {
      companyKey: 'check point',
      name: 'Check Point',
      vacancies: 12,
      closed: 0,
      fit: 2,
      almost: 3,
      interested: 1,
      applied: 0,
      countries: ['IL', 'UA'],
      sources: [{ sourceId: 3, name: 'Check Point board' }],
      lastSeenAt: '2026-11-28T06:00:00.000Z',
      isViewed: false
    }
  ]
};

/**
 * Render the list for an address
 *
 * @param {Record<string, string>} [query]
 *
 * @returns {void}
 */
function renderList(query: Record<string, string> = {}): void {
  renderWithProviders(<CompanyList list={LIST} search={parseCompanySearch(query)} countries={['IL', 'GB']} phone={false} />);
}

describe('CompanyList', () => {
  afterEach(() => {
    replace.mockReset();
  });

  it('shows a row per company: the name opens its page, the counts, the countries and the sources', () => {
    renderList();

    const link = screen.getByRole('link', { name: 'Check Point' });
    const row = link.closest('tr') as HTMLElement;

    expect(link.getAttribute('href')).toBe('/en/companies/check%20point');
    expect(within(row).getByText('Fit: 2')).toBeDefined();
    expect(within(row).getByText('Almost: 3')).toBeDefined();
    expect(within(row).getByText('IL, UA')).toBeDefined();
    expect(within(row).getByText('Check Point board')).toBeDefined();
  });

  it('carries the filters of the list into the link of a company', () => {
    renderList({ matched: 'false' });

    expect(screen.getByRole('link', { name: 'Check Point' }).getAttribute('href')).toBe(
      `/en/companies/check%20point?from=${encodeURIComponent('matched=false')}`
    );
  });

  it('opens every company, not only the fitting ones, through the address', async () => {
    renderList();

    await userEvent.click(screen.getByRole('switch', { name: 'Only fit / almost' }));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/companies?matched=false', { scroll: false }));
  });

  it('counts the closed vacancies too through the address', async () => {
    renderList();

    await userEvent.click(screen.getByRole('switch', { name: 'Count closed' }));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/companies?closed=true', { scroll: false }));
  });

  it('clears the countries to any through the address', async () => {
    renderList();

    const field = screen.getByRole('combobox', { name: 'Country' }).closest('.mantine-InputWrapper-root') as HTMLElement;

    await userEvent.click(within(field).getAllByRole('button', { hidden: true }).at(-1) as HTMLElement);

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/companies?country=', { scroll: false }));
  });

  it('sorts by a column through the address', async () => {
    renderList();

    await userEvent.click(screen.getAllByText('Company').find(element => element.closest('thead')) as HTMLElement);

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith(expect.stringMatching(/^\/companies\?sort=name/), { scroll: false }));
  });

  it('searches a company a moment after the typing stops', async () => {
    renderList();

    await userEvent.type(screen.getByPlaceholderText('Search…'), 'acme');

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/companies?q=acme', { scroll: false }));
  });
});
