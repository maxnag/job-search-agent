import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { decideMailReplyAction } from '@/app/[locale]/applications/actions';
import { MailReplyErrorEnum } from '@/applications/mail-reply-error.enum';

import { renderWithProviders } from '../../../test/render';
import { MailReplyUnbindButton } from './mail-reply-unbind-button';

vi.mock('@/app/[locale]/applications/actions', () => ({ decideMailReplyAction: vi.fn() }));

describe('MailReplyUnbindButton', () => {
  afterEach(() => {
    vi.mocked(decideMailReplyAction).mockReset();
  });

  it('unties the reply of the status', async () => {
    vi.mocked(decideMailReplyAction).mockResolvedValue({});
    renderWithProviders(<MailReplyUnbindButton jobMailMessageId={7} />);

    await userEvent.click(screen.getByRole('button', { name: 'Untie' }));

    await waitFor(() => {
      expect(decideMailReplyAction).toHaveBeenCalledTimes(1);
    });

    const form = vi.mocked(decideMailReplyAction).mock.calls[0]?.[1];

    expect(form?.get('job_mail_message_id')).toBe('7');
    expect(form?.get('decision')).toBe('unbind');
    expect(screen.queryByText('Not untied — try again')).toBeNull();
  });

  it('says it was not untied, with the request id', async () => {
    vi.mocked(decideMailReplyAction).mockResolvedValue({ error: MailReplyErrorEnum.DECIDED, requestId: 'req-2' });
    renderWithProviders(<MailReplyUnbindButton jobMailMessageId={7} />);

    await userEvent.click(screen.getByRole('button', { name: 'Untie' }));

    expect(await screen.findByText('Not untied — try again')).toBeDefined();
    expect(screen.getByText('req-2')).toBeDefined();
  });
});
