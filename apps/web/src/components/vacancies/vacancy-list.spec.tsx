import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  UIDeviceEnum,
  UIFilterPanelEnum,
  VacancyActionKindEnum,
  VacancyMatchVerdictEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

import type { VacancyListType } from '@/server/schemas/vacancy-list.schema';
import { rememberFiltersOpenAction } from '@/ui-state/ui-state.actions';
import { parseVacancySearch } from '@/vacancies/vacancy-search.helper';
import { VACANCY_SEARCH_COMPANY } from '@/vacancies/vacancy-search.schema';

import { renderWithProviders } from '../../../test/render';
import { VacancyList } from './vacancy-list';

const replace = vi.fn();

vi.mock('@/i18n/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  useRouter: () => ({ replace }),
  usePathname: () => '/vacancies'
}));
vi.mock('@/ui-state/ui-state.actions', () => ({
  rememberSearchAction: vi.fn(async () => Promise.resolve()),
  rememberFiltersOpenAction: vi.fn(async () => Promise.resolve())
}));

const LIST: VacancyListType = {
  total: 26,
  page: 1,
  pageSize: 25,
  vacancies: [
    {
      vacancyId: 7,
      title: 'Backend Developer',
      company: 'Northwind',
      companyKey: 'northwind',
      city: 'Haifa',
      country: 'IL',
      workMode: WorkModeEnum.HYBRID,
      level: null,
      stage: VacancyStageEnum.EXTRACTED,
      skipReason: null,
      source: 'Northwind',
      firstSeenAt: '2026-11-20T18:43:00.000Z',
      lastAction: VacancyActionKindEnum.INTERESTED,
      isViewed: false,
      verdicts: [{ profile: 'developer', verdict: VacancyMatchVerdictEnum.FIT, findings: [] }]
    }
  ]
};

const OPTIONS = {
  sources: [{ sourceId: 3, name: 'Northwind' }],
  countries: ['IL', 'UA'],
  cities: [
    { country: 'IL', city: 'Haifa' },
    { country: 'UA', city: 'Kyiv' }
  ]
};

const COMPANY_FOLD = { panel: UIFilterPanelEnum.COMPANY, device: UIDeviceEnum.DESKTOP, opened: true };

/**
 * Render the list with the defaults of an empty address
 *
 * @param {{ phone?: boolean, filtersOpened?: boolean, query?: Record<string, string | string[]> }} [options]
 * @param {boolean} [options.phone]
 * @param {boolean} [options.filtersOpened]
 * @param {Record<string, string | string[]>} [options.query]
 *
 * @returns {void}
 */
function renderList(options: { phone?: boolean; filtersOpened?: boolean; query?: Record<string, string | string[]> } = {}): void {
  renderWithProviders(
    <VacancyList
      list={LIST}
      options={OPTIONS}
      search={parseVacancySearch(options.query ?? {})}
      phone={options.phone ?? false}
      filtersFold={{
        panel: UIFilterPanelEnum.VACANCIES,
        device: options.phone ? UIDeviceEnum.PHONE : UIDeviceEnum.DESKTOP,
        opened: options.filtersOpened ?? true
      }}
    />
  );
}

describe('VacancyList', () => {
  afterEach(() => {
    replace.mockReset();
    vi.mocked(rememberFiltersOpenAction).mockClear();
  });

  it('shows a row per vacancy: the title links to the card, the place starts with the country, the time has 24 hours', () => {
    renderList();

    const row = screen.getByRole('link', { name: 'Backend Developer' }).closest('tr') as HTMLElement;

    expect(screen.getByRole('link', { name: 'Backend Developer' }).getAttribute('href')).toBe('/en/vacancies/7');
    expect(within(row).getByText('IL, Haifa')).toBeDefined();
    expect(within(row).getByText('Hybrid')).toBeDefined();
    expect(within(row).getByText('Nov 20, 2026, 18:43')).toBeDefined();
    expect(within(row).getByText('Interested')).toBeDefined();
  });

  it('explains a skipped row by its reason, or by the stage when it has none', async () => {
    const skipped = {
      ...LIST.vacancies[0],
      vacancyId: 9,
      title: 'Designer',
      stage: VacancyStageEnum.SKIPPED,
      skipReason: 'role design is not searched',
      workMode: null,
      level: null,
      lastAction: null,
      verdicts: []
    };
    const bare = { ...skipped, vacancyId: 10, title: 'Writer', skipReason: null };

    renderWithProviders(
      <VacancyList
        list={{ ...LIST, vacancies: [skipped, bare] as VacancyListType['vacancies'] }}
        options={OPTIONS}
        search={parseVacancySearch({})}
        phone={false}
        filtersFold={{ panel: UIFilterPanelEnum.VACANCIES, device: UIDeviceEnum.DESKTOP, opened: false }}
      />
    );

    const [first, second] = screen.getAllByText('Skipped by filter').filter(element => element.closest('tbody'));

    await userEvent.hover(first as HTMLElement);
    expect(await screen.findByText('role design is not searched')).toBeDefined();
    await userEvent.hover(second as HTMLElement);
    expect(await screen.findByText(/Screened out by the code/)).toBeDefined();
  });

  it('counts the shown opened vacancies as one more filter', () => {
    renderList();
    expect(screen.getByRole('button', { name: /^Filters/ }).textContent).toContain('6');
    cleanup();

    renderList({ query: { viewed: 'true' } });
    expect(screen.getByRole('button', { name: /^Filters/ }).textContent).toContain('7');
  });

  it('links the company of a row to its page', () => {
    renderList();

    expect(screen.getByRole('link', { name: 'Northwind' }).getAttribute('href')).toBe('/en/companies/northwind');
  });

  it('leads the cards of a company page back to it and leaves its company unlinked', () => {
    renderWithProviders(
      <VacancyList
        list={LIST}
        options={OPTIONS}
        search={parseVacancySearch({})}
        phone={false}
        filtersFold={COMPANY_FOLD}
        companyKey="northwind"
      />
    );

    expect(screen.queryByRole('link', { name: 'Northwind' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Backend Developer' }).getAttribute('href')).toContain('company=northwind');
  });

  it.each([
    ['leaves the countries of the search of a company page out of the link of the card', {}, null],
    ['carries cleared countries of a company page into the link of the card', { country: '' }, 'country=']
  ])('%s', (_case, query, from) => {
    renderWithProviders(
      <VacancyList
        list={LIST}
        options={OPTIONS}
        search={parseVacancySearch(query, VACANCY_SEARCH_COMPANY)}
        phone={false}
        filtersFold={COMPANY_FOLD}
        companyKey="northwind"
      />
    );

    const href = new URL(screen.getByRole('link', { name: 'Backend Developer' }).getAttribute('href') ?? '', 'http://localhost');

    expect(href.pathname).toBe('/en/vacancies/7');
    expect(href.searchParams.get('company')).toBe('northwind');
    expect(href.searchParams.get('from')).toBe(from);
  });

  it('carries the filters of the list into the link of the card', () => {
    renderList({ query: { country: '', page: '2' } });

    expect(screen.getByRole('link', { name: 'Backend Developer' }).getAttribute('href')).toBe(
      `/en/vacancies/7?from=${encodeURIComponent('country=&page=2')}`
    );
  });

  it('counts the filters in force on the button', () => {
    renderList();

    expect(screen.getByRole('button', { name: /^Filters/ }).textContent).toBe('Filters6');
  });

  it('opens the next page through the address', async () => {
    renderList();

    await userEvent.click(screen.getByRole('button', { name: '2' }));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/vacancies?page=2', { scroll: false }));
  });

  it('sorts by a column through the address, back on the first page', async () => {
    renderList({ query: { page: '2' } });

    await userEvent.click(screen.getByText('Title'));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/vacancies?sort=title', { scroll: false }));
  });

  it('brings every filter back to its default', async () => {
    renderList({ query: { country: '', q: 'react', workMode: 'remote' } });

    await userEvent.click(screen.getByRole('button', { name: 'Default filters' }));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/vacancies', { scroll: false }));
  });

  it('applies the search a moment after the owner stops typing', async () => {
    renderList();

    await userEvent.type(screen.getByLabelText('ID, title or company'), 'react');

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/vacancies?q=react', { scroll: false });
    });
    await vi.waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
  });

  it('folds the filters and remembers it for this kind of device', async () => {
    renderList();

    const toggle = screen.getByRole('button', { name: /^Filters/ });

    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    await userEvent.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(rememberFiltersOpenAction).toHaveBeenCalledWith('vacancies', 'desktop', false);
  });

  it('comes folded on a phone with compact fields and remembers an unfold as the phone', async () => {
    renderList({ phone: true, filtersOpened: false });

    const toggle = screen.getByRole('button', { name: /^Filters/ });

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByLabelText('ID, title or company').closest('[data-size]')?.getAttribute('data-size')).toBe('xs');

    await userEvent.click(toggle);

    expect(rememberFiltersOpenAction).toHaveBeenCalledWith('vacancies', 'phone', true);
  });

  it.each<Record<string, string | string[]>>([{}, { verdict: 'no_fit' }, { verdict: ['no_fit', 'almost'] }])(
    'shows the column of actions right after the ID whatever the verdict filter (%o)',
    query => {
      renderList({ query });

      const headers = [...document.querySelectorAll('thead th')].map(header => header.textContent);
      const row = screen.getByRole('link', { name: 'Backend Developer' }).closest('tr') as HTMLElement;

      expect(headers.slice(0, 3)).toEqual(['ID', 'Actions', 'Title']);
      expect(within(row).getByRole('button', { name: 'Interested' })).toBeDefined();
      expect(within(row).getByRole('button', { name: 'Skip' })).toBeDefined();
    }
  );
});
