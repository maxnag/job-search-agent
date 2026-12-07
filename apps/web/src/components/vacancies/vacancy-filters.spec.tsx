import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { VacancyStageEnum } from '@job-agent/shared';

import { parseVacancySearch } from '@/vacancies/vacancy-search.helper';

import { renderWithProviders } from '../../../test/render';
import { VacancyFilters } from './vacancy-filters';

const OPTIONS = {
  sources: [{ sourceId: 3, name: 'Northwind' }],
  countries: ['IL', 'GB'],
  cities: [
    { country: 'IL', city: 'Haifa' },
    { country: 'GB', city: 'Haifa' },
    { country: null, city: 'Remote' }
  ]
};

/**
 * Render the filters of an address
 *
 * @param {Record<string, string>} query
 * @param {(changes: Record<string, unknown>) => void} onChange
 *
 * @returns {void}
 */
function renderFilters(query: Record<string, string>, onChange = vi.fn()): void {
  renderWithProviders(
    <VacancyFilters search={parseVacancySearch(query)} options={OPTIONS} compact={false} ofCompany={false} onChange={onChange} />
  );
}

describe('VacancyFilters', () => {
  it('shows the opened vacancies through a switch', async () => {
    const onChange = vi.fn();

    renderFilters({}, onChange);
    await userEvent.click(screen.getByRole('switch', { name: 'Show viewed' }));

    expect(onChange).toHaveBeenCalledWith({ viewed: true });
  });

  it('has no switch of the opened vacancies on a company page', () => {
    renderWithProviders(<VacancyFilters search={parseVacancySearch({})} options={OPTIONS} compact={false} ofCompany onChange={vi.fn()} />);

    expect(screen.queryByRole('switch', { name: 'Show viewed' })).toBeNull();
    expect(screen.getByRole('switch', { name: 'Show closed' })).toBeDefined();
  });

  it('explains the stage Skipped by filter on its chosen value', async () => {
    renderFilters({ stage: VacancyStageEnum.SKIPPED });

    await userEvent.hover(screen.getAllByText('Skipped by filter')[0] as HTMLElement);

    expect(await screen.findByText(/Screened out by the code by its title or place/)).toBeDefined();
  });

  it('explains the stage Skipped by filter in the list of stages', async () => {
    renderFilters({ stage: '' });

    await userEvent.click(screen.getByRole('combobox', { name: 'Stage' }));

    const option = await screen.findByRole('option', { name: 'Skipped by filter', hidden: true });

    await userEvent.hover(within(option).getByText('Skipped by filter'));
    expect(await screen.findByText(/Screened out by the code by its title or place/)).toBeDefined();
  });

  it('checks the chosen stages in the list of stages, as every other list does', async () => {
    const search = parseVacancySearch(
      new URLSearchParams([
        ['stage', VacancyStageEnum.EXTRACTED],
        ['stage', VacancyStageEnum.SKIPPED]
      ])
    );

    renderWithProviders(<VacancyFilters search={search} options={OPTIONS} compact={false} ofCompany={false} onChange={vi.fn()} />);

    await userEvent.click(screen.getByRole('combobox', { name: 'Stage' }));

    const option = async (name: string): Promise<HTMLElement> => screen.findByRole('option', { name, hidden: true });

    expect((await option('Extracted')).querySelector('svg')).not.toBeNull();
    expect((await option('Skipped by filter')).querySelector('svg')).not.toBeNull();
    expect((await option('Closed')).querySelector('svg')).toBeNull();
    expect((await option('Awaiting extraction')).querySelector('svg')).toBeNull();
  });

  it('removes a chosen stage through its pill', () => {
    const onChange = vi.fn();

    renderFilters({ stage: VacancyStageEnum.SKIPPED }, onChange);

    const pill = screen
      .getAllByText('Skipped by filter')
      .map(element => element.closest('[class*="Pill-root"]'))
      .find(element => element !== null) as HTMLElement;

    fireEvent.click(pill.querySelector('button') as HTMLElement);

    expect(onChange).toHaveBeenCalledWith({ stage: [] });
  });

  it('offers a city once, with the country of its first place', async () => {
    renderFilters({});

    await userEvent.click(screen.getByRole('combobox', { name: 'City' }));

    const city = screen.getByRole('combobox', { name: 'City' });
    const listbox = document.getElementById(city.getAttribute('aria-controls') ?? '') as HTMLElement;

    expect(
      within(listbox)
        .getAllByRole('option', { hidden: true })
        .map(option => option.textContent)
    ).toEqual(['IL, Haifa', 'Remote']);
  });

  it('offers the cities of the default countries first, then the others', async () => {
    const cities = [
      { country: 'GB', city: 'Haifa' },
      { country: 'GB', city: 'London' },
      { country: 'IL', city: 'Haifa' },
      { country: null, city: 'Remote' },
      { country: 'UA', city: 'Kyiv' }
    ];

    renderWithProviders(
      <VacancyFilters
        search={parseVacancySearch({})}
        options={{ ...OPTIONS, cities }}
        compact={false}
        ofCompany={false}
        onChange={vi.fn()}
      />
    );

    const city = screen.getByRole('combobox', { name: 'City' });

    await userEvent.click(city);

    const listbox = document.getElementById(city.getAttribute('aria-controls') ?? '') as HTMLElement;

    expect(
      within(listbox)
        .getAllByRole('option', { hidden: true })
        .map(option => option.textContent)
    ).toEqual(['IL, Haifa', 'UA, Kyiv', 'GB, London', 'Remote']);
  });

  it('drops a company filter through its badge', async () => {
    const onChange = vi.fn();

    renderFilters({ company: 'Acme' }, onChange);
    await userEvent.click(within(screen.getByText('Company: Acme').closest('.mantine-Badge-root') as HTMLElement).getByRole('button'));

    expect(onChange).toHaveBeenCalledWith({ company: undefined });
  });

  it('applies the switch of the closed vacancies', async () => {
    const onChange = vi.fn();

    renderFilters({}, onChange);
    await userEvent.click(screen.getByRole('switch', { name: 'Show closed' }));

    expect(onChange).toHaveBeenCalledWith({ closed: true });
  });

  it.each([
    ['Verdict', 'Almost', { verdict: ['fit'] }],
    ['My choice', 'Skipped', { lastAction: ['interested', 'applied', 'none', 'skipped'] }],
    ['Level', 'Junior', { level: ['senior', 'staff', 'principal', 'junior'] }],
    ['Country', 'GB', { country: ['IL', 'UA', 'GB'] }],
    ['City', 'IL, Haifa', { city: 'Haifa' }],
    ['Work mode', 'Remote', { workMode: 'remote' }],
    ['Source', 'Northwind', { sourceId: 3 }],
    ['Found', 'Last 7 days', { sinceDays: 7 }]
  ])('applies a value picked in %s — a chosen one is taken back', async (field, option, change) => {
    const onChange = vi.fn();

    renderFilters({}, onChange);

    const input = screen.getByRole('combobox', { name: field });
    const listbox = () => document.getElementById(input.getAttribute('aria-controls') ?? '') as HTMLElement;

    await userEvent.click(input);
    fireEvent.click(within(listbox()).getByRole('option', { name: option, hidden: true }));

    expect(onChange).toHaveBeenCalledWith(change);
  });

  it.each([
    ['City', { city: 'Haifa' }, { city: undefined }],
    ['Work mode', { work_mode: 'remote' }, { workMode: undefined }],
    ['Source', { source_id: '3' }, { sourceId: undefined }],
    ['Found', {}, { sinceDays: undefined }]
  ])('clears %s to any', (field, query, change) => {
    const onChange = vi.fn();

    renderFilters(query, onChange);

    const wrapper = screen.getByRole('combobox', { name: field }).closest('[class*="InputWrapper-root"]') as HTMLElement;

    fireEvent.click(wrapper.querySelector('button') as HTMLElement);

    expect(onChange).toHaveBeenCalledWith(change);
  });

  it('applies a search by id, title or company a moment after the typing stops, and small fields on a phone', async () => {
    const onChange = vi.fn();

    renderWithProviders(<VacancyFilters search={parseVacancySearch({})} options={OPTIONS} compact ofCompany={false} onChange={onChange} />);
    await userEvent.type(screen.getByLabelText('ID, title or company'), '1234');

    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith({ q: '1234' }));
    expect(screen.getByLabelText('ID, title or company').closest('[data-size]')?.getAttribute('data-size')).toBe('xs');
  });

  it('has no filter by reason', () => {
    renderWithProviders(
      <VacancyFilters search={parseVacancySearch({})} options={OPTIONS} compact={false} ofCompany={false} onChange={vi.fn()} />
    );

    expect(screen.queryByLabelText('Reason')).toBeNull();
  });
});
