import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApplicationChannelEnum, ApplicationStatusEnum, UIDeviceEnum, UIFilterPanelEnum, VacancyStageEnum } from '@job-agent/shared';

import { parseApplicationSearch } from '@/applications/application-search.helper';
import type { ApplicationListType } from '@/server/schemas/application-list.schema';

import { renderWithProviders } from '../../../test/render';
import { ApplicationList } from './application-list';

const replace = vi.fn();

vi.mock('@/i18n/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  useRouter: () => ({ replace }),
  usePathname: () => '/applications'
}));
vi.mock('@/ui-state/ui-state.actions', () => ({
  rememberSearchAction: vi.fn(async () => Promise.resolve()),
  rememberFiltersOpenAction: vi.fn(async () => Promise.resolve())
}));

const LIST: ApplicationListType = {
  total: 1,
  page: 1,
  pageSize: 25,
  applications: [
    {
      applicationId: 12,
      vacancyId: 7,
      title: 'Backend Developer',
      company: 'Northwind',
      companyKey: 'northwind',
      country: 'IL',
      stage: VacancyStageEnum.EXTRACTED,
      status: ApplicationStatusEnum.INTERVIEW,
      channel: ApplicationChannelEnum.LINKEDIN,
      appliedAt: '2026-11-20T09:00:00.000Z',
      statusAt: '2026-11-25',
      isViewed: false
    }
  ]
};

/**
 * Render the list for an address
 *
 * @param {{ query?: Record<string, string>, filtersOpened?: boolean, countries?: string[] }} [options]
 * @param {Record<string, string>} [options.query]
 * @param {boolean} [options.filtersOpened]
 * @param {string[]} [options.countries]
 *
 * @returns {void}
 */
function renderList(options: { query?: Record<string, string>; filtersOpened?: boolean; countries?: string[] } = {}): void {
  renderWithProviders(
    <ApplicationList
      list={LIST}
      search={parseApplicationSearch(options.query ?? {})}
      countries={options.countries ?? ['IL', 'DE']}
      phone={false}
      filtersFold={{ panel: UIFilterPanelEnum.APPLICATIONS, device: UIDeviceEnum.DESKTOP, opened: options.filtersOpened ?? true }}
    />
  );
}

/**
 * The field of a filter with its label
 *
 * @param {string} label
 *
 * @returns {HTMLElement}
 */
function field(label: string): HTMLElement {
  return screen.getByRole('combobox', { name: label });
}

/**
 * The values picked in a multi-select, as its pills show them
 *
 * @param {string} label
 *
 * @returns {string[]}
 */
function picked(label: string): string[] {
  const wrapper = field(label).closest('[class*="InputWrapper-root"]') as HTMLElement;

  return [...wrapper.querySelectorAll('[class*="Pill-label"]')].map(pill => pill.textContent ?? '');
}

/**
 * The options of the list a field opens
 *
 * @param {HTMLElement} input
 *
 * @returns {HTMLElement}
 */
function listbox(input: HTMLElement): HTMLElement {
  return document.getElementById(input.getAttribute('aria-controls') ?? '') as HTMLElement;
}

describe('ApplicationList', () => {
  afterEach(() => {
    replace.mockReset();
  });

  it('shows the filters with the defaults — the statuses under way, Israel and Ukraine — and the table', () => {
    renderList();

    expect(picked('Status')).toEqual(['Applied', 'Responded', 'Interview', 'Offer']);
    expect(picked('Country')).toEqual(['No country', 'IL', 'UA']);
    expect(screen.getByRole('button', { name: /^Filters/ }).textContent).toBe('Filters2');
    expect(screen.getByRole('link', { name: 'Backend Developer' })).toBeDefined();
  });

  it('counts each filter in force', () => {
    renderList({ query: { q: 'north', channel: 'none', since_days: '30', status: '', country: '' } });

    expect(screen.getByRole('button', { name: /^Filters/ }).textContent).toBe('Filters3');
  });

  it('starts folded when the owner left it so', () => {
    renderList({ filtersOpened: false });

    expect(screen.getByRole('button', { name: /^Filters/ }).getAttribute('aria-expanded')).toBe('false');
  });

  it('offers the default countries, the countries of the vacancies and those of the address, once each', async () => {
    renderList({ query: { country: 'PL' } });

    await userEvent.click(field('Country'));

    expect(
      within(listbox(field('Country')))
        .getAllByRole('option', { hidden: true })
        .map(option => option.textContent)
    ).toEqual(['No country', 'IL', 'UA', 'DE', 'PL']);
  });

  it('puts a channel into the address, the first page again', async () => {
    renderList({ query: { page: '3' } });

    await userEvent.click(field('Channel'));
    fireEvent.click(within(listbox(field('Channel'))).getByRole('option', { name: 'Not told', hidden: true }));

    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/applications?channel=none', { scroll: false }));
  });

  it('writes an emptied country filter as "any"', async () => {
    renderList();

    const wrapper = field('Country').closest('[class*="InputWrapper-root"]') as HTMLElement;

    fireEvent.click([...wrapper.querySelectorAll('button')].at(-1) as HTMLElement);

    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/applications?country=', { scroll: false }));
  });

  it('puts the search into the address a moment after the typing stops', async () => {
    renderList();

    await userEvent.type(screen.getByLabelText('Vacancy ID, company or title'), 'north');

    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/applications?q=north', { scroll: false }));
  });

  it('puts a status taken out into the address', async () => {
    renderList();

    const wrapper = field('Status').closest('[class*="InputWrapper-root"]') as HTMLElement;

    fireEvent.click(wrapper.querySelector('button') as HTMLElement);

    await vi.waitFor(() =>
      expect(replace).toHaveBeenLastCalledWith('/applications?status=responded&status=interview&status=offer', { scroll: false })
    );
  });

  it('puts a period into the address', async () => {
    renderList();

    await userEvent.click(field('Sent'));
    fireEvent.click(within(listbox(field('Sent'))).getByRole('option', { name: 'last 30 days', hidden: true }));

    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/applications?since_days=30', { scroll: false }));
  });

  it('shows the opened applications by the switch beside the filters, folded too, and counts it', async () => {
    renderList({ filtersOpened: false });

    fireEvent.click(screen.getByRole('switch', { name: 'Show viewed' }));

    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/applications?viewed=true', { scroll: false }));
  });

  it('counts the opened applications shown as a filter in force', () => {
    renderList({ query: { viewed: 'true', status: '', country: '' } });

    expect(screen.getByRole('button', { name: /^Filters/ }).textContent).toBe('Filters1');
  });
});
