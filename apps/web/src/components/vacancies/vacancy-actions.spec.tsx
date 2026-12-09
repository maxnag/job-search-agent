import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApplicationChannelEnum, VacancyActionKindEnum } from '@job-agent/shared';

import { recordAction } from '@/app/[locale]/vacancies/actions';

import { renderWithProviders } from '../../../test/render';
import { VacancyActions } from './vacancy-actions';

vi.mock('@/app/[locale]/vacancies/actions', () => ({ recordAction: vi.fn() }));

const PROFILES = [
  { profileId: 1, profile: 'developer' },
  { profileId: 2, profile: 'lead' }
];

/**
 * The buttons of a vacancy with an application already open, one profile fitting
 *
 * @param {Partial<React.ComponentProps<typeof VacancyActions>>} [props]
 *
 * @returns {React.JSX.Element}
 */
function actions(props: Partial<React.ComponentProps<typeof VacancyActions>> = {}): React.JSX.Element {
  return (
    <VacancyActions
      vacancyId={7}
      current={null}
      hasApplication
      profiles={PROFILES.slice(0, 1)}
      suggested={ApplicationChannelEnum.LINKEDIN}
      similar={[]}
      phone={false}
      {...props}
    />
  );
}

/**
 * The form the last press sent
 *
 * @returns {FormData | undefined}
 */
function sent(): FormData | undefined {
  return vi.mocked(recordAction).mock.calls.at(-1)?.[1];
}

/**
 * Which buttons say they are the chosen one
 *
 * @returns {string[]}
 */
function pressed(): string[] {
  return screen
    .getAllByRole('button')
    .filter(button => button.getAttribute('aria-pressed') === 'true')
    .map(button => button.textContent ?? '');
}

describe('VacancyActions', () => {
  afterEach(() => {
    vi.mocked(recordAction).mockReset();
  });

  it('shows the three choices and marks the latest one with a border', () => {
    renderWithProviders(actions({ current: VacancyActionKindEnum.SKIPPED }));

    expect(screen.getAllByRole('button').map(button => button.textContent)).toEqual(['Interested', 'Skip', 'Applied']);
    expect(pressed()).toEqual(['Skip']);
    expect(screen.getByRole('button', { name: 'Skip' }).style.border).toContain('var(--mantine-color-red-filled)');
    expect(screen.getByRole('button', { name: 'Applied' }).style.border).toContain('transparent');
  });

  it('marks nothing before the first choice', () => {
    renderWithProviders(actions());

    expect(pressed()).toEqual([]);
  });

  it('sends the press with the vacancy and the choice — applied straight away when the application is open', async () => {
    vi.mocked(recordAction).mockResolvedValue({ kind: VacancyActionKindEnum.APPLIED, failed: false });
    renderWithProviders(actions());

    await userEvent.click(screen.getByRole('button', { name: 'Applied' }));

    await waitFor(() => {
      expect(recordAction).toHaveBeenCalledTimes(1);
    });

    const form = vi.mocked(recordAction).mock.calls[0]?.[1];

    expect(form?.get('vacancy_id')).toBe('7');
    expect(form?.get('kind')).toBe('applied');
  });

  it('says the choice was not saved and leaves the mark where it was when the API fails', async () => {
    vi.mocked(recordAction).mockResolvedValue({ kind: VacancyActionKindEnum.SKIPPED, failed: true });
    renderWithProviders(actions({ current: VacancyActionKindEnum.SKIPPED }));

    await userEvent.click(screen.getByRole('button', { name: 'Applied' }));

    expect(await screen.findByText('The choice was not saved — the API did not answer. Try again.')).toBeDefined();
    expect(pressed()).toEqual(['Skip']);
  });

  it('shows the request id of a failed press under the error, to find it in the logs', async () => {
    vi.mocked(recordAction).mockResolvedValue({
      kind: VacancyActionKindEnum.SKIPPED,
      failed: true,
      requestId: '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d'
    });
    renderWithProviders(actions({ current: VacancyActionKindEnum.SKIPPED }));

    await userEvent.click(screen.getByRole('button', { name: 'Applied' }));

    expect(await screen.findByText('0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d')).toBeDefined();
  });

  describe('applied before the application is open', () => {
    it('asks how the application went, the channel of the vacancy chosen, and sends nothing yet', async () => {
      renderWithProviders(actions({ hasApplication: false }));

      await userEvent.click(screen.getByRole('button', { name: 'Applied' }));

      const dialog = await screen.findByRole('dialog', { name: 'Applied' });
      const radios = within(dialog).getAllByRole('radio');

      expect(radios.map(radio => radio.textContent)).toEqual([
        expect.stringContaining('Form on the site'),
        expect.stringContaining('LinkedIn'),
        expect.stringContaining('Job platform'),
        expect.stringContaining('E-mail'),
        expect.stringContaining('I don’t remember')
      ]);
      expect(within(dialog).getByRole('radio', { checked: true }).textContent).toContain('Easy Apply');
      expect(within(dialog).queryByLabelText('Resume of the profile')).toBeNull();
      expect(recordAction).not.toHaveBeenCalled();
    });

    it('sends the channel chosen; one profile fitting is not sent — the API takes it', async () => {
      vi.mocked(recordAction).mockResolvedValue({ kind: VacancyActionKindEnum.APPLIED, failed: false });
      renderWithProviders(actions({ hasApplication: false }));

      await userEvent.click(screen.getByRole('button', { name: 'Applied' }));
      await userEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: /^E-mail/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() => {
        expect(recordAction).toHaveBeenCalledTimes(1);
      });
      expect(sent()?.get('vacancy_id')).toBe('7');
      expect(sent()?.get('kind')).toBe('applied');
      expect(sent()?.get('channel')).toBe('email');
      expect(sent()?.get('profile_id')).toBe('');
    });

    it('sends an empty channel for «I don’t remember»', async () => {
      vi.mocked(recordAction).mockResolvedValue({ kind: VacancyActionKindEnum.APPLIED, failed: false });
      renderWithProviders(actions({ hasApplication: false }));

      await userEvent.click(screen.getByRole('button', { name: 'Applied' }));
      await userEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: /^I don’t remember/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() => {
        expect(recordAction).toHaveBeenCalledTimes(1);
      });
      expect(sent()?.get('channel')).toBe('');
    });

    it('offers the profiles when several fit, the best first, and sends the one chosen', async () => {
      vi.mocked(recordAction).mockResolvedValue({ kind: VacancyActionKindEnum.APPLIED, failed: false });
      renderWithProviders(actions({ hasApplication: false, profiles: PROFILES }));

      await userEvent.click(screen.getByRole('button', { name: 'Applied' }));

      const select = within(await screen.findByRole('dialog')).getByRole('combobox', { name: 'Resume of the profile' });

      expect((select as HTMLInputElement).value).toBe('developer');

      fireEvent.click(select);
      fireEvent.click(await screen.findByRole('option', { name: 'lead', hidden: true }));
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() => {
        expect(recordAction).toHaveBeenCalledTimes(1);
      });
      expect(sent()?.get('profile_id')).toBe('2');
      expect(sent()?.get('channel')).toBe('linkedin');
    });

    it('stores nothing when the window is cancelled', async () => {
      renderWithProviders(actions({ hasApplication: false }));

      await userEvent.click(screen.getByRole('button', { name: 'Applied' }));
      await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      expect(recordAction).not.toHaveBeenCalled();
      expect(pressed()).toEqual([]);
    });
  });
});
