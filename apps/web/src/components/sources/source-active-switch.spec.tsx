import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setSourceActiveAction } from '@/app/[locale]/sources/actions';

import { renderWithProviders } from '../../../test/render';
import { SourceActiveSwitch } from './source-active-switch';

vi.mock('@/app/[locale]/sources/actions', () => ({ setSourceActiveAction: vi.fn() }));

/**
 * The switch on the screen
 *
 * @returns {HTMLInputElement}
 */
function control(): HTMLInputElement {
  return screen.getByRole<HTMLInputElement>('switch', { name: 'Source Acme is on' });
}

describe('SourceActiveSwitch', () => {
  afterEach(() => {
    vi.mocked(setSourceActiveAction).mockReset();
  });

  it.each([
    [true, false],
    [false, true]
  ])('sends the other state — from %s', async (isActive, sent) => {
    vi.mocked(setSourceActiveAction).mockResolvedValue(true);
    renderWithProviders(<SourceActiveSwitch sourceId={3} name="Acme" isActive={isActive} />);

    expect(control().checked).toBe(isActive);
    await userEvent.click(control());

    await waitFor(() => expect(setSourceActiveAction).toHaveBeenCalledWith(3, sent));
    expect(screen.queryByText(/Not saved/)).toBeNull();
  });

  it('shows the new state and waits while it is sent', async () => {
    const answer = Promise.withResolvers<boolean>();

    vi.mocked(setSourceActiveAction).mockReturnValue(answer.promise);
    renderWithProviders(<SourceActiveSwitch sourceId={3} name="Acme" isActive />);

    await userEvent.click(control());

    await waitFor(() => expect(control().disabled).toBe(true));
    expect(control().checked).toBe(false);
    answer.resolve(true);
    await waitFor(() => expect(control().disabled).toBe(false));
  });

  it('comes back and says so when the change was not saved', async () => {
    vi.mocked(setSourceActiveAction).mockResolvedValue(false);
    renderWithProviders(<SourceActiveSwitch sourceId={3} name="Acme" isActive />);

    await userEvent.click(control());

    expect(await screen.findByText('Not saved. The API may be stopped.')).toBeDefined();
    expect(control().checked).toBe(true);
  });
});
