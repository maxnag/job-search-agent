import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '../../test/render';
import { FormModal } from './form-modal';

/**
 * A form that reports it is busy as soon as it is mounted, when told to
 *
 * @param {{ busy: boolean, onBusyChange: (busy: boolean) => void }} props
 *
 * @returns {React.JSX.Element}
 */
function Form({ busy, onBusyChange }: Readonly<{ busy: boolean; onBusyChange: (busy: boolean) => void }>): React.JSX.Element {
  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);

  return <input aria-label="Link" />;
}

/**
 * Render the button with a form that is busy or not
 *
 * @param {boolean} busy
 *
 * @returns {void}
 */
function renderModal(busy: boolean): void {
  renderWithProviders(
    <FormModal labels={{ button: 'Add a source', title: 'Add a career page' }} icon={null} phone={false}>
      {onBusyChange => <Form busy={busy} onBusyChange={onBusyChange} />}
    </FormModal>
  );
}

describe('FormModal', () => {
  it('opens the window with the form on the button and closes it with the cross', async () => {
    renderModal(false);

    expect(screen.queryByLabelText('Link')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Add a source' }));
    expect(await screen.findByRole('dialog', { name: 'Add a career page' })).toBeDefined();
    expect(screen.queryByText(/Wait for the answer/)).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: '' }));
    await waitFor(() => expect(screen.queryByLabelText('Link')).toBeNull());
  });

  it('keeps the window open, without its cross, while the form is sending, and says to wait', async () => {
    renderModal(true);

    await userEvent.click(screen.getByRole('button', { name: 'Add a source' }));

    expect(await screen.findByText(/Wait for the answer/)).toBeDefined();
    await screen.findByLabelText('Link');
    expect(screen.queryAllByRole('button')).toHaveLength(1);
    await userEvent.keyboard('{Escape}');
    expect(screen.getByLabelText('Link')).toBeDefined();
  });

  it('asks the browser to confirm leaving the page while the form is sending', async () => {
    renderModal(true);

    await userEvent.click(screen.getByRole('button', { name: 'Add a source' }));
    await screen.findByText(/Wait for the answer/);

    const event = new Event('beforeunload', { cancelable: true });

    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });
});
