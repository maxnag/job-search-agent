import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MailReplyKindEnum } from '@job-agent/shared';

import { decideMailReplyAction } from '@/app/[locale]/applications/actions';
import { MailReplyErrorEnum } from '@/applications/mail-reply-error.enum';
import type { MailReplyListType } from '@/server/schemas/mail-reply-list.schema';

import { renderWithProviders } from '../../../test/render';
import { MailReplyList } from './mail-reply-list';

vi.mock('@/app/[locale]/applications/actions', () => ({ decideMailReplyAction: vi.fn() }));

/**
 * A reply waiting for the owner
 *
 * @param {Partial<MailReplyListType['mailReplies'][number]>} changes
 *
 * @returns {MailReplyListType['mailReplies'][number]}
 */
function reply(changes: Partial<MailReplyListType['mailReplies'][number]> = {}): MailReplyListType['mailReplies'][number] {
  return {
    jobMailMessageId: 9,
    kind: MailReplyKindEnum.REJECTED,
    company: 'Northwind',
    position: 'Data Engineer',
    summary: 'They went on with others',
    eventDate: '2026-12-01',
    senderDomain: 'talent.northwind.example',
    receivedAt: '2026-11-25T12:00:00.000Z',
    messageId: '<reply-9@example.com>',
    fitting: [{ applicationId: 4, vacancyId: 40, title: 'Data Engineer', company: 'Northwind' }],
    ...changes
  };
}

/**
 * The form the last decision sent
 *
 * @returns {FormData | undefined}
 */
function sent(): FormData | undefined {
  return vi.mocked(decideMailReplyAction).mock.calls.at(-1)?.[1];
}

describe('MailReplyList', () => {
  afterEach(() => {
    vi.mocked(decideMailReplyAction).mockReset();
  });

  it('says every reply is tied when none waits', () => {
    renderWithProviders(<MailReplyList replies={[]} />);

    expect(screen.getByText('Every reply is tied to its application')).toBeDefined();
  });

  it('shows what the reply said, where it came from, and a link to it in Gmail', () => {
    renderWithProviders(<MailReplyList replies={[reply()]} />);

    expect(screen.getByText('Rejected')).toBeDefined();
    expect(screen.getByText('Northwind')).toBeDefined();
    expect(screen.getByText('They went on with others')).toBeDefined();
    expect(screen.getByText(/from talent\.northwind\.example · Date set: 2026-12-01/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Open in Gmail' }).getAttribute('href')).toBe(
      'https://mail.google.com/mail/#search/rfc822msgid:%3Creply-9%40example.com%3E'
    );
  });

  it('names what the reply left out, offers no Gmail link without a Message-ID, and asks for a vacancy ID or link with no fitting application', () => {
    renderWithProviders(<MailReplyList replies={[reply({ company: null, position: null, messageId: null, fitting: [] })]} />);

    expect(screen.getByText('Company not named')).toBeDefined();
    expect(screen.getByText('Position not named')).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Open in Gmail' })).toBeNull();
    expect(screen.getByText(/^No application of this company — tie it by the vacancy ID, or by its link/)).toBeDefined();
  });

  it('ties the reply to a fitting application by one press', async () => {
    vi.mocked(decideMailReplyAction).mockResolvedValue({});
    renderWithProviders(<MailReplyList replies={[reply()]} />);

    await userEvent.click(screen.getByRole('button', { name: '#40 · Data Engineer · Northwind' }));

    await waitFor(() => {
      expect(decideMailReplyAction).toHaveBeenCalledTimes(1);
    });
    expect(sent()?.get('job_mail_message_id')).toBe('9');
    expect(sent()?.get('decision')).toBe('bind');
    expect(sent()?.get('vacancy')).toBe('40');
  });

  it.each([
    ['ID', '77'],
    ['link', 'https://jobs.board.example/northwind/8']
  ])('ties the reply to the vacancy %s typed', async (_case, typed) => {
    vi.mocked(decideMailReplyAction).mockResolvedValue({});
    renderWithProviders(<MailReplyList replies={[reply({ fitting: [] })]} />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Vacancy ID or link' }), typed);
    await userEvent.click(screen.getByRole('button', { name: 'Tie' }));

    await waitFor(() => {
      expect(sent()?.get('vacancy')).toBe(typed);
    });
  });

  it('asks for a vacancy ID or link before sending a tie without one', async () => {
    renderWithProviders(<MailReplyList replies={[reply()]} />);

    await userEvent.click(screen.getByRole('button', { name: 'Tie' }));

    expect(await screen.findByText('Enter a vacancy ID or its link, http(s)')).toBeDefined();
    expect(decideMailReplyAction).not.toHaveBeenCalled();
  });

  it('sets the reply aside', async () => {
    vi.mocked(decideMailReplyAction).mockResolvedValue({});
    renderWithProviders(<MailReplyList replies={[reply()]} />);

    await userEvent.click(screen.getByRole('button', { name: 'Not about an application' }));

    await waitFor(() => {
      expect(sent()?.get('decision')).toBe('dismiss');
    });
    expect(sent()?.has('vacancy')).toBe(false);
  });

  it('says why the API refused, with the request id', async () => {
    vi.mocked(decideMailReplyAction).mockResolvedValue({ error: MailReplyErrorEnum.NOT_APPLIED, requestId: 'req-1' });
    renderWithProviders(<MailReplyList replies={[reply()]} />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Vacancy ID or link' }), '41');
    await userEvent.click(screen.getByRole('button', { name: 'Tie' }));

    expect(await screen.findByText('This vacancy has no application — press Applied on it first')).toBeDefined();
    expect(screen.getByText('req-1')).toBeDefined();
  });
});
