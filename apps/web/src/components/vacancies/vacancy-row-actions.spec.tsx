import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { VacancyActionKindEnum } from '@job-agent/shared';

import { recordAction } from '@/app/[locale]/vacancies/actions';
import type { IVacancyActionState } from '@/vacancies/vacancy-action-state.interface';

import { renderWithProviders } from '../../../test/render';
import { VacancyRowActions } from './vacancy-row-actions';

vi.mock('@/app/[locale]/vacancies/actions', () => ({ recordAction: vi.fn() }));

/**
 * Which buttons say they are the chosen one
 *
 * @returns {string[]}
 */
function pressed(): string[] {
  return screen
    .getAllByRole('button')
    .filter(button => button.getAttribute('aria-pressed') === 'true')
    .map(button => button.getAttribute('aria-label') ?? '');
}

describe('VacancyRowActions', () => {
  afterEach(() => {
    vi.mocked(recordAction).mockReset();
  });

  it('offers Interested and Skip only, the latest choice with a border', () => {
    renderWithProviders(<VacancyRowActions vacancyId={7} current={VacancyActionKindEnum.SKIPPED} />);

    expect(screen.getAllByRole('button').map(button => button.getAttribute('aria-label'))).toEqual(['Interested', 'Skip']);
    expect(pressed()).toEqual(['Skip']);
    expect(screen.getByRole('button', { name: 'Skip' }).style.border).toContain('var(--mantine-color-red-filled)');
    expect(screen.getByRole('button', { name: 'Interested' }).style.border).toContain('transparent');
  });

  it('sends the press with the vacancy and the choice', async () => {
    vi.mocked(recordAction).mockResolvedValue({ kind: VacancyActionKindEnum.SKIPPED, failed: false });
    renderWithProviders(<VacancyRowActions vacancyId={7} current={null} />);

    await userEvent.click(screen.getByRole('button', { name: 'Skip' }));

    await waitFor(() => {
      expect(recordAction).toHaveBeenCalledTimes(1);
    });

    const form = vi.mocked(recordAction).mock.calls[0]?.[1];

    expect(form?.get('vacancy_id')).toBe('7');
    expect(form?.get('kind')).toBe('skipped');
  });

  it('disables both buttons and marks the press until the answer comes, so quick presses send one request', async () => {
    const answer = Promise.withResolvers<IVacancyActionState>();

    vi.mocked(recordAction).mockReturnValue(answer.promise);
    renderWithProviders(<VacancyRowActions vacancyId={7} current={null} />);

    await userEvent.click(screen.getByRole('button', { name: 'Interested' }));

    await waitFor(() => {
      expect(screen.getAllByRole('button').every(button => button.hasAttribute('disabled'))).toBe(true);
    });
    expect(pressed()).toEqual(['Interested']);

    await userEvent.click(screen.getByRole('button', { name: 'Interested' }), { pointerEventsCheck: 0 });
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }), { pointerEventsCheck: 0 });

    expect(recordAction).toHaveBeenCalledTimes(1);

    answer.resolve({ kind: VacancyActionKindEnum.INTERESTED, failed: false });

    await waitFor(() => {
      expect(screen.getAllByRole('button').some(button => button.hasAttribute('disabled'))).toBe(false);
    });
  });

  it('marks the row when the API fails and leaves the choice as it was', async () => {
    vi.mocked(recordAction).mockResolvedValue({ kind: null, failed: true });
    renderWithProviders(<VacancyRowActions vacancyId={7} current={null} />);

    await userEvent.click(screen.getByRole('button', { name: 'Skip' }));

    expect(await screen.findByLabelText('The choice was not saved — the API did not answer. Try again.')).toBeDefined();
    expect(pressed()).toEqual([]);
  });

  it('names the request id of a failed press in the hint of the mark, to find it in the logs', async () => {
    vi.mocked(recordAction).mockResolvedValue({ kind: null, failed: true, requestId: '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d' });
    renderWithProviders(<VacancyRowActions vacancyId={7} current={null} />);

    await userEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await userEvent.hover(await screen.findByLabelText('The choice was not saved — the API did not answer. Try again.'));

    expect(await screen.findByText('0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d')).toBeDefined();
  });
});
