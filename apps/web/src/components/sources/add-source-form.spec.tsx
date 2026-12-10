import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ATSKindEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { addSourceAction } from '@/app/[locale]/sources/actions';
import { SourceAddErrorEnum } from '@/sources/source-add-error.enum';

import { renderWithProviders } from '../../../test/render';
import { AddSourceForm } from './add-source-form';

vi.mock('@/app/[locale]/sources/actions', () => ({ addSourceAction: vi.fn() }));

/**
 * Open the window of the form
 *
 * @returns {Promise<void>}
 */
async function open(): Promise<void> {
  renderWithProviders(<AddSourceForm phone={false} />);
  await userEvent.click(screen.getByRole('button', { name: 'Add a source' }));
  await screen.findByLabelText(/Link to the career page/);
}

describe('AddSourceForm', () => {
  afterEach(() => {
    vi.mocked(addSourceAction).mockReset();
  });

  it('says under the link it is missing, before anything is sent', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(screen.getByText('Give the link to the career page.')).toBeDefined();
    expect(addSourceAction).not.toHaveBeenCalled();
  });

  it('says under the link it is not http(s), and clears it on typing', async () => {
    await open();
    await userEvent.type(screen.getByLabelText(/Link to the career page/), 'ftp://careers.example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(screen.getByText('This is not an http(s) link.')).toBeDefined();
    await userEvent.type(screen.getByLabelText(/Link to the career page/), 'x');
    expect(screen.queryByText('This is not an http(s) link.')).toBeNull();
  });

  it('sends a right link and shows what was added, the link kept in its field', async () => {
    vi.mocked(addSourceAction).mockResolvedValue({
      answer: {
        created: true,
        scanQueued: true,
        source: { sourceId: 29, name: 'Example', url: 'https://careers.example.com/jobs', fetchMode: SourceFetchModeEnum.HTML },
        board: null,
        positions: null,
        entries: null,
        passing: null,
        located: null,
        similar: [{ sourceId: 3, name: 'Acme', url: 'https://jobs.lever.co/acme' }],
        looksLikePosting: true
      },
      error: null
    });
    await open();
    await userEvent.type(screen.getByLabelText(/Link to the career page/), 'https://careers.example.com/jobs');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('Added: Example (HTML page)')).toBeDefined();
    expect(screen.getByText('Its first scan is queued.')).toBeDefined();
    expect(screen.getByText('Looks like the same company as: #3 Acme')).toBeDefined();
    expect(screen.getByText('The address looks like one vacancy, not a list.')).toBeDefined();
    expect(screen.getByLabelText<HTMLInputElement>(/Link to the career page/).value).toBe('https://careers.example.com/jobs');
  });

  it('shows the entries of a new feed', async () => {
    vi.mocked(addSourceAction).mockResolvedValue({
      answer: {
        created: true,
        scanQueued: true,
        source: { sourceId: 30, name: 'Jobs', url: 'https://jobs.example.com/rss/', fetchMode: SourceFetchModeEnum.FEED },
        board: null,
        positions: null,
        entries: 69,
        passing: null,
        located: null,
        similar: [],
        looksLikePosting: false
      },
      error: null
    });
    await open();
    await userEvent.type(screen.getByLabelText(/Link to the career page/), 'https://jobs.example.com/rss/');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('Added: Jobs (RSS / Atom feed)')).toBeDefined();
    expect(screen.getByText('69 entries; the scan opens the page of each new one for the company and the place')).toBeDefined();
  });

  it.each([
    [SourceAddErrorEnum.BOARD_UNREADABLE, 'The board was not read — nothing added.'],
    [SourceAddErrorEnum.PAGE_UNREADABLE, 'We could not open this page. Check the link or try again later. The source was not added.'],
    [SourceAddErrorEnum.FAILED, 'The source was not added. The API may be stopped.']
  ])('shows why the API refused the link — %s', async (error, text) => {
    vi.mocked(addSourceAction).mockResolvedValue({ answer: null, error });
    await open();
    await userEvent.type(screen.getByLabelText(/Link to the career page/), 'https://jobs.lever.co/nobody');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByText(text)).toBeDefined();
  });

  it('shows the request id of a refusal under its message, to find it in the logs', async () => {
    vi.mocked(addSourceAction).mockResolvedValue({
      answer: null,
      error: SourceAddErrorEnum.PAGE_UNREADABLE,
      requestId: '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d'
    });
    await open();
    await userEvent.type(screen.getByLabelText(/Link to the career page/), 'https://careers.example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d')).toBeDefined();
  });

  it('says a name too long under the name', async () => {
    await open();
    await userEvent.type(screen.getByLabelText(/Link to the career page/), 'https://careers.example.com');
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'x'.repeat(201) } });
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(screen.getByText('The name is too long — 200 characters at most.')).toBeDefined();
    expect(addSourceAction).not.toHaveBeenCalled();
  });

  it('names a link that already is a source, and the positions of a board it read', async () => {
    vi.mocked(addSourceAction).mockResolvedValue({
      answer: {
        created: false,
        scanQueued: false,
        source: { sourceId: 3, name: 'Acme', url: 'https://jobs.lever.co/acme', fetchMode: SourceFetchModeEnum.ATS },
        board: { kind: ATSKindEnum.LEVER, board: 'acme' },
        positions: 20,
        entries: null,
        passing: 4,
        located: 18,
        similar: [],
        looksLikePosting: false
      },
      error: null
    });
    await open();
    await userEvent.type(screen.getByLabelText(/Link to the career page/), 'https://jobs.lever.co/acme');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('Already a source: Acme')).toBeDefined();
    expect(screen.getByText('20 positions, 4 pass the company and place screening')).toBeDefined();
    expect(screen.queryByText('Its first scan is queued.')).toBeNull();
    expect(screen.queryByText(/Looks like the same company/)).toBeNull();
    expect(screen.queryByText(/looks like one vacancy/)).toBeNull();
  });
});
