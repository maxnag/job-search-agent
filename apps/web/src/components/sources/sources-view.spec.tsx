import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ATSKindEnum, SourceCandidateStatusEnum, SourceFetchModeEnum, SourceStatusEnum } from '@job-agent/shared';

import type { SourceCandidateListType } from '@/server/schemas/source-candidate-list.schema';
import type { SourceListType } from '@/server/schemas/source-list.schema';
import { parseSourceSearch } from '@/sources/source-search.helper';

import { renderWithProviders } from '../../../test/render';
import { SourcesView } from './sources-view';

const replace = vi.fn();

vi.mock('@/i18n/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  useRouter: () => ({ replace }),
  usePathname: () => '/sources'
}));
vi.mock('@/ui-state/ui-state.actions', () => ({
  rememberSearchAction: vi.fn(async () => Promise.resolve()),
  rememberFiltersOpenAction: vi.fn(async () => Promise.resolve())
}));

vi.mock('@/app/[locale]/sources/actions', () => ({
  addSourceAction: vi.fn(),
  decideCandidateAction: vi.fn(),
  setSourceActiveAction: vi.fn()
}));

vi.mock('@/app/[locale]/actions', () => ({ markViewedAction: vi.fn(async () => Promise.resolve()) }));

const SOURCES: SourceListType = [
  {
    sourceId: 3,
    name: 'Acme',
    url: 'https://job-boards.greenhouse.io/acme',
    fetchMode: SourceFetchModeEnum.ATS,
    isActive: true,
    status: SourceStatusEnum.BLOCKED,
    lastScanAt: '2026-11-28T06:00:00.000Z',
    lastError: 'HTTP 429 from the board',
    lastVacancyAt: null,
    vacancies: 16,
    openVacancies: 12,
    fit: 2,
    almost: 3,
    isViewed: false
  }
];

const CANDIDATES: SourceCandidateListType = Array.from({ length: 30 }, (_, index) => ({
  sourceCandidateId: index + 1,
  atsKind: ATSKindEnum.LEVER,
  board: `board-${index + 1}`,
  boardURL: `https://jobs.lever.co/board-${index + 1}`,
  company: `Company ${index + 1}`,
  status: index === 0 ? SourceCandidateStatusEnum.ADDED : SourceCandidateStatusEnum.PROPOSED,
  positions: 20,
  matching: 4,
  unknown: 1,
  examples: ['Senior Backend Engineer'],
  checkedAt: '2026-11-27T10:00:00.000Z',
  notifiedAt: null,
  isViewed: false,
  source: index === 0 ? { sourceId: 31, name: 'Company 1' } : null
}));

describe('SourcesView', () => {
  afterEach(() => {
    replace.mockReset();
  });

  it('shows a source: the page opens in a new tab, its kind, its status and its open vacancies', () => {
    renderWithProviders(<SourcesView search={parseSourceSearch({})} sources={SOURCES} candidates={[]} phone={false} />);

    const row = screen.getByRole('link', { name: /Acme/ }).closest('tr') as HTMLElement;

    expect(screen.getByRole('link', { name: /Acme/ }).getAttribute('target')).toBe('_blank');
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeDefined();
    expect(within(row).getByRole<HTMLInputElement>('switch', { name: 'Source Acme is on' }).checked).toBe(true);
    expect(within(row).getByText('ATS board')).toBeDefined();
    expect(within(row).getByText('Blocked by the site')).toBeDefined();
    expect(within(row).getByRole('link', { name: '12' }).getAttribute('href')).toContain('/en/vacancies?');
  });

  it('switches to the candidates through the address', async () => {
    renderWithProviders(<SourcesView search={parseSourceSearch({})} sources={SOURCES} candidates={[]} phone={false} />);

    await userEvent.click(screen.getByRole('tab', { name: 'Candidates' }));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/sources?tab=candidates', { scroll: false }));
  });

  it('shows the candidates a page at a time, an added one without buttons', async () => {
    renderWithProviders(
      <SourcesView search={parseSourceSearch({ tab: 'candidates' })} sources={[]} candidates={CANDIDATES} phone={false} />
    );

    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeDefined();

    const added = screen.getByText('Company 1').closest('tr') as HTMLElement;

    expect(within(added).queryByRole('button', { name: 'Add' })).toBeNull();
    expect(screen.getByText('Company 25')).toBeDefined();
    expect(screen.queryByText('Company 26')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '2' }));
    expect(await screen.findByText('Company 26')).toBeDefined();
  });

  it('filters the sources by status and clears the switch to any through the address', async () => {
    renderWithProviders(<SourcesView search={parseSourceSearch({})} sources={SOURCES} candidates={[]} phone={false} />);

    await userEvent.click(screen.getByRole('combobox', { name: 'Status' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Forbidden by robots.txt', hidden: true }));
    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/sources?status=blocked_by_robots', { scroll: false }));

    await userEvent.click(screen.getByRole('combobox', { name: 'Kind' }));
    fireEvent.click(await screen.findByRole('option', { name: 'JavaScript page', hidden: true }));
    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/sources?fetch_mode=rendered', { scroll: false }));

    await userEvent.click(screen.getByRole('combobox', { name: 'Switched on' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Off', hidden: true }));
    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/sources?active=false', { scroll: false }));
  });

  it('filters the candidates by status through the address', async () => {
    renderWithProviders(<SourcesView search={parseSourceSearch({ tab: 'candidates' })} sources={[]} candidates={[]} phone={false} />);

    await userEvent.click(screen.getByRole('combobox', { name: 'Status' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Nothing fitting', hidden: true }));

    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/sources?tab=candidates&candidate_status=empty', { scroll: false }));
  });

  it('sorts the sources by id through the address', async () => {
    renderWithProviders(<SourcesView search={parseSourceSearch({})} sources={SOURCES} candidates={[]} phone={false} />);

    await userEvent.click(screen.getByText('ID'));

    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/sources?order=asc', { scroll: false }));
  });

  it('sorts the candidates by id through the address, from the first page', async () => {
    renderWithProviders(
      <SourcesView search={parseSourceSearch({ tab: 'candidates' })} sources={[]} candidates={CANDIDATES} phone={false} />
    );

    await userEvent.click(screen.getByRole('button', { name: '2' }));
    await userEvent.click(screen.getByText('ID'));

    await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith('/sources?tab=candidates&candidate_sort=id', { scroll: false }));
    expect(await screen.findByText('Company 1')).toBeDefined();
  });

  it('shows the last error of a source on its status', async () => {
    renderWithProviders(<SourcesView search={parseSourceSearch({})} sources={SOURCES} candidates={[]} phone={false} />);

    await userEvent.hover(screen.getAllByText('Blocked by the site').find(element => element.closest('tbody')) as HTMLElement);

    expect(await screen.findByText('HTTP 429 from the board')).toBeDefined();
  });

  it('turns the pages of the candidates by the size chosen', async () => {
    renderWithProviders(
      <SourcesView search={parseSourceSearch({ tab: 'candidates' })} sources={[]} candidates={CANDIDATES} phone={false} />
    );

    await userEvent.click(screen.getByRole('button', { name: '25' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: '50' }));

    expect(await screen.findByText('Company 30')).toBeDefined();
  });
});
