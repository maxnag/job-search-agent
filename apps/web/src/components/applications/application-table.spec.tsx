import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApplicationChannelEnum, ApplicationSortEnum, ApplicationStatusEnum, SortOrderEnum, VacancyStageEnum } from '@job-agent/shared';

import { parseApplicationSearch } from '@/applications/application-search.helper';
import type { ApplicationListType } from '@/server/schemas/application-list.schema';

import { renderWithProviders } from '../../../test/render';
import { ApplicationTable } from './application-table';

const ROW: ApplicationListType['applications'][number] = {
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
};

/**
 * Render the table with the given rows for an address
 *
 * @param {ApplicationListType['applications']} rows
 * @param {Record<string, string>} [query]
 * @param {(changes: object) => void} [onChange]
 *
 * @returns {void}
 */
function renderTable(
  rows: ApplicationListType['applications'],
  query: Record<string, string> = {},
  onChange: (changes: object) => void = vi.fn()
): void {
  renderWithProviders(
    <ApplicationTable
      list={{ total: rows.length, page: 1, pageSize: 25, applications: rows }}
      search={parseApplicationSearch(query)}
      fetching={false}
      onChange={onChange}
    />
  );
}

describe('ApplicationTable', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 10, 29, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a row: the vacancy, the company and country, the status, the channel, the day sent and the days since the status', () => {
    renderTable([ROW]);

    const row = screen.getByRole('link', { name: 'Backend Developer' }).closest('tr') as HTMLElement;

    expect(within(row).getByRole('link', { name: 'Northwind' }).getAttribute('href')).toBe('/en/companies/northwind');
    expect(within(row).getByText('· IL')).toBeDefined();
    expect(within(row).getByText('Interview')).toBeDefined();
    expect(within(row).getByText('LinkedIn')).toBeDefined();
    expect(within(row).getByText('Nov 20, 2026')).toBeDefined();
    expect(within(row).getByText('4')).toBeDefined();
  });

  it('names a row by the id of its vacancy, not of the application', () => {
    renderTable([ROW]);

    const row = screen.getByRole('link', { name: 'Backend Developer' }).closest('tr') as HTMLElement;

    expect(within(row).getByText('7')).toBeDefined();
    expect(within(row).queryByText('12')).toBeNull();
    expect(screen.getByText('Vacancy ID')).toBeDefined();
  });

  it('leads to the card with the filters to come back to, none for the defaults', () => {
    renderTable([ROW], { channel: 'none' });

    expect(screen.getByRole('link', { name: 'Backend Developer' }).getAttribute('href')).toBe('/en/applications/12?from=channel%3Dnone');
  });

  it('leads to the card without filters for the defaults', () => {
    renderTable([ROW]);

    expect(screen.getByRole('link', { name: 'Backend Developer' }).getAttribute('href')).toBe('/en/applications/12');
  });

  it('marks a closed vacancy and an application whose channel was not told', () => {
    renderTable([{ ...ROW, stage: VacancyStageEnum.CLOSED, channel: null }]);

    expect(screen.getByText('Closed')).toBeDefined();
    expect(screen.getByText('not told')).toBeDefined();
  });

  it('says so when nothing matches', () => {
    renderTable([]);

    expect(screen.getAllByText('No applications match the filters').length).toBeGreaterThan(0);
  });

  it('sorts by the company, then the other way', async () => {
    const onChange = vi.fn();

    renderTable([ROW], { sort: ApplicationSortEnum.COMPANY, order: SortOrderEnum.ASC }, onChange);

    await userEvent.click(screen.getByRole('button', { name: /Company/ }));

    expect(onChange).toHaveBeenLastCalledWith({ sort: ApplicationSortEnum.COMPANY, order: SortOrderEnum.DESC });
  });
});
