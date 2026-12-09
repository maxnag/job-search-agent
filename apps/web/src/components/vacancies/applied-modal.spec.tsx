import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ApplicationChannelEnum, ApplicationStatusEnum } from '@job-agent/shared';

import { renderWithProviders } from '../../../test/render';
import { AppliedModal } from './applied-modal';

const PROFILES = [
  { profileId: 1, profile: 'developer' },
  { profileId: 2, profile: 'lead' }
];

/**
 * Render the open window
 *
 * @param {Partial<React.ComponentProps<typeof AppliedModal>>} [props]
 *
 * @returns {{ onSubmit: ReturnType<typeof vi.fn>, onClose: ReturnType<typeof vi.fn> }}
 */
function renderModal(props: Partial<React.ComponentProps<typeof AppliedModal>> = {}): {
  onSubmit: ReturnType<typeof vi.fn>;
  onClose: ReturnType<typeof vi.fn>;
} {
  const onSubmit = vi.fn();
  const onClose = vi.fn();

  renderWithProviders(
    <AppliedModal
      opened
      profiles={PROFILES.slice(0, 1)}
      suggested={ApplicationChannelEnum.PLATFORM}
      similar={[]}
      phone={false}
      onClose={onClose}
      onSubmit={onSubmit}
      {...props}
    />
  );

  return { onSubmit, onClose };
}

describe('AppliedModal', () => {
  it('shows every channel with a hint and «I don’t remember», the channel of the vacancy chosen', async () => {
    renderModal();

    const dialog = await screen.findByRole('dialog', { name: 'Applied' });

    expect(within(dialog).getAllByRole('radio')).toHaveLength(5);
    expect(within(dialog).getByRole('radio', { checked: true }).textContent).toBe(
      'Job platformThrough your account on a job site: Workday, AllJobs, Drushim, Djinni, DOU…'
    );
  });

  it('hands back the channel chosen and no profile when one fits', async () => {
    const { onSubmit } = renderModal();

    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: /^LinkedIn/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).toHaveBeenCalledWith({ channel: ApplicationChannelEnum.LINKEDIN, profileId: null });
  });

  it('hands back no channel for «I don’t remember»', async () => {
    const { onSubmit } = renderModal();

    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: /^I don’t remember/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).toHaveBeenCalledWith({ channel: null, profileId: null });
  });

  it('hands back the profile chosen when several fit, the best one first', async () => {
    const { onSubmit } = renderModal({ profiles: PROFILES });

    const select = within(await screen.findByRole('dialog')).getByRole('combobox', { name: 'Resume of the profile' });

    expect((select as HTMLInputElement).value).toBe('developer');

    await userEvent.click(select);
    fireEvent.click(await screen.findByRole('option', { name: 'lead', hidden: true }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).toHaveBeenCalledWith({ channel: ApplicationChannelEnum.PLATFORM, profileId: 2 });
  });

  it('hands back no profile when none fits', async () => {
    const { onSubmit } = renderModal({ profiles: [] });

    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Save' }));

    expect(onSubmit).toHaveBeenCalledWith({ channel: ApplicationChannelEnum.PLATFORM, profileId: null });
  });

  it('closes without handing anything back', async () => {
    const { onSubmit, onClose } = renderModal();

    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps a window on a computer', async () => {
    renderModal();

    expect((await screen.findByRole('dialog')).getAttribute('data-full-screen')).toBeNull();
  });

  it('takes the whole screen on a phone', async () => {
    renderModal({ phone: true });

    expect((await screen.findByRole('dialog')).getAttribute('data-full-screen')).toBe('true');
  });

  it('shows no warning without similar applications', async () => {
    renderModal();

    expect(within(await screen.findByRole('dialog')).queryByText('You already applied to a similar position')).toBeNull();
  });

  it('warns of the applications that may be the same position and still saves', async () => {
    const { onSubmit } = renderModal({
      similar: [
        {
          applicationId: 3,
          vacancyId: 5,
          title: 'Backend Developer',
          company: 'Northwind.io',
          url: 'https://boards.example.com/northwind/5',
          appliedAt: '2026-11-18T08:00:00.000Z',
          status: ApplicationStatusEnum.RESPONDED
        }
      ]
    });

    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).getByText('You already applied to a similar position')).toBeDefined();
    expect(within(dialog).getByRole('link', { name: '#5 · Backend Developer' }).getAttribute('href')).toBe('/en/vacancies/5');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(onSubmit).toHaveBeenCalled();
  });
});
