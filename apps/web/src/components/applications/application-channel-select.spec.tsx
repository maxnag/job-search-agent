import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApplicationChannelEnum } from '@job-agent/shared';

import { setChannelAction } from '@/app/[locale]/applications/actions';

import { renderWithProviders } from '../../../test/render';
import { ApplicationChannelSelect } from './application-channel-select';

vi.mock('@/app/[locale]/applications/actions', () => ({ setChannelAction: vi.fn() }));

/**
 * Pick a channel in the select
 *
 * @param {string} label
 *
 * @returns {Promise<void>}
 */
async function pick(label: string): Promise<void> {
  const input = screen.getByRole('combobox', { name: 'Channel' });

  await userEvent.click(input);
  fireEvent.click(
    within(document.getElementById(input.getAttribute('aria-controls') ?? '') as HTMLElement).getByRole('option', {
      name: label,
      hidden: true
    })
  );
}

describe('ApplicationChannelSelect', () => {
  afterEach(() => {
    vi.mocked(setChannelAction).mockReset();
  });

  it('shows the channel told, or asks to choose one', () => {
    renderWithProviders(<ApplicationChannelSelect applicationId={12} channel={null} />);

    expect(screen.getByPlaceholderText('Not told — choose')).toBeDefined();
  });

  it('sends the channel picked with the application', async () => {
    vi.mocked(setChannelAction).mockResolvedValue({ failed: false });
    renderWithProviders(<ApplicationChannelSelect applicationId={12} channel={ApplicationChannelEnum.FORM} />);

    await pick('E-mail');

    await waitFor(() => {
      expect(setChannelAction).toHaveBeenCalledTimes(1);
    });

    const form = vi.mocked(setChannelAction).mock.calls[0]?.[1];

    expect(form?.get('application_id')).toBe('12');
    expect(form?.get('channel')).toBe('email');
  });

  it('says the channel was not saved when the server fails, with the request id to find it in the logs', async () => {
    vi.mocked(setChannelAction).mockResolvedValue({ failed: true, requestId: '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d' });
    renderWithProviders(<ApplicationChannelSelect applicationId={12} channel={null} />);

    await pick('LinkedIn');

    expect(await screen.findByText('The channel was not saved')).toBeDefined();
    expect(screen.getByText('0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d')).toBeDefined();
    expect(document.querySelector('p p')).toBeNull();
  });
});
