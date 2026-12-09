import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApplicationEventSourceEnum, ApplicationStatusEnum } from '@job-agent/shared';

import { addEventAction, decideMailReplyAction } from '@/app/[locale]/applications/actions';
import { ApplicationEventErrorEnum } from '@/applications/application-event-error.enum';
import { MailReplyErrorEnum } from '@/applications/mail-reply-error.enum';

import { renderWithProviders } from '../../../test/render';
import { ApplicationHistory } from './application-history';

vi.mock('@/app/[locale]/applications/actions', () => ({ addEventAction: vi.fn(), decideMailReplyAction: vi.fn() }));

const EVENTS = [
  {
    applicationEventId: 2,
    status: ApplicationStatusEnum.INTERVIEW,
    at: '2026-11-25',
    note: 'call with the team lead',
    source: ApplicationEventSourceEnum.WEB,
    jobMailMessageId: null
  },
  {
    applicationEventId: 1,
    status: ApplicationStatusEnum.APPLIED,
    at: '2026-11-20',
    note: null,
    source: ApplicationEventSourceEnum.WEB,
    jobMailMessageId: null
  }
];

/**
 * Pick a status in the form
 *
 * @param {string} label
 *
 * @returns {Promise<void>}
 */
async function pickStatus(label: string): Promise<void> {
  const input = screen.getByRole('combobox', { name: 'Status' });

  await userEvent.click(input);
  fireEvent.click(
    within(document.getElementById(input.getAttribute('aria-controls') ?? '') as HTMLElement).getByRole('option', {
      name: label,
      hidden: true
    })
  );
}

describe('ApplicationHistory', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 10, 29, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(addEventAction).mockReset();
    vi.mocked(decideMailReplyAction).mockReset();
  });

  it('shows the statuses in the order of their days with their notes', () => {
    renderWithProviders(<ApplicationHistory applicationId={12} events={EVENTS} />);

    const items = [...document.querySelectorAll('.mantine-Timeline-item')].map(item => item.textContent);

    expect(items).toEqual([expect.stringMatching(/^Applied/), expect.stringMatching(/^Interview.*call with the team lead$/)]);
    expect(screen.getByText('call with the team lead')).toBeDefined();
  });

  it('marks a status read from a reply e-mail, and only that one', () => {
    renderWithProviders(
      <ApplicationHistory
        applicationId={12}
        events={[
          ...EVENTS,
          {
            applicationEventId: 3,
            status: ApplicationStatusEnum.REJECTED,
            at: '2026-11-27',
            note: 'Rejected after review',
            source: ApplicationEventSourceEnum.MAIL,
            jobMailMessageId: 7
          }
        ]}
      />
    );

    const items = [...document.querySelectorAll('.mantine-Timeline-item')].map(item => item.textContent);

    expect(items).toEqual([
      expect.not.stringContaining('from a reply e-mail'),
      expect.not.stringContaining('from a reply e-mail'),
      expect.stringMatching(/^Rejected.*from a reply e-mail.*Rejected after review$/)
    ]);
  });

  it('unties a status read from a reply, and offers it on no other status', async () => {
    vi.mocked(decideMailReplyAction).mockResolvedValue({});
    renderWithProviders(
      <ApplicationHistory
        applicationId={12}
        events={[
          ...EVENTS,
          {
            applicationEventId: 3,
            status: ApplicationStatusEnum.REJECTED,
            at: '2026-11-27',
            note: null,
            source: ApplicationEventSourceEnum.MAIL,
            jobMailMessageId: 7
          }
        ]}
      />
    );

    const untie = screen.getAllByRole('button', { name: 'Untie' });

    expect(untie).toHaveLength(1);

    await userEvent.click(untie[0] as HTMLElement);

    await waitFor(() => {
      expect(decideMailReplyAction).toHaveBeenCalledTimes(1);
    });

    const form = vi.mocked(decideMailReplyAction).mock.calls[0]?.[1];

    expect(form?.get('job_mail_message_id')).toBe('7');
    expect(form?.get('decision')).toBe('unbind');
  });

  it('says a status was not untied, with the request id', async () => {
    vi.mocked(decideMailReplyAction).mockResolvedValue({ error: MailReplyErrorEnum.FAILED, requestId: 'req-1' });
    renderWithProviders(
      <ApplicationHistory
        applicationId={12}
        events={[
          {
            applicationEventId: 3,
            status: ApplicationStatusEnum.REJECTED,
            at: '2026-11-27',
            note: null,
            source: ApplicationEventSourceEnum.MAIL,
            jobMailMessageId: 7
          }
        ]}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Untie' }));

    expect(await screen.findByText('Not untied — try again')).toBeDefined();
    expect(screen.getByText('req-1')).toBeDefined();
  });

  it('shows the closing of the vacancy as itself, not as a status of the application', () => {
    renderWithProviders(
      <ApplicationHistory
        applicationId={12}
        events={[
          ...EVENTS,
          {
            applicationEventId: 4,
            status: ApplicationStatusEnum.INTERVIEW,
            at: '2026-11-28',
            note: null,
            source: ApplicationEventSourceEnum.VACANCY_CLOSED,
            jobMailMessageId: null
          }
        ]}
      />
    );

    const items = [...document.querySelectorAll('.mantine-Timeline-item')].map(item => item.textContent);

    expect(items).toHaveLength(3);
    expect(items[2]).toMatch(/^Vacancy closed/);
    expect(items[2]).not.toContain('Interview');
    expect(screen.getByText('Vacancy closed').closest('.mantine-Badge-root')?.getAttribute('style')).toContain('--mantine-color-gray');
  });

  it('asks for a status before sending anything', async () => {
    renderWithProviders(<ApplicationHistory applicationId={12} events={EVENTS} />);

    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('Choose a status')).toBeDefined();
    expect(addEventAction).not.toHaveBeenCalled();
  });

  it('sends the status of today with the trimmed note and clears the form once saved', async () => {
    vi.mocked(addEventAction).mockResolvedValue({ errors: {}, saved: 1 });
    renderWithProviders(<ApplicationHistory applicationId={12} events={EVENTS} />);

    await pickStatus('Offer');
    await userEvent.type(screen.getByRole('textbox', { name: 'Note' }), '  offer by phone ');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => {
      expect(addEventAction).toHaveBeenCalledTimes(1);
    });

    const form = vi.mocked(addEventAction).mock.calls[0]?.[1];

    expect(form?.get('application_id')).toBe('12');
    expect(form?.get('status')).toBe('offer');
    expect(form?.get('at')).toBe('2026-11-29');
    expect(form?.get('note')).toBe('offer by phone');
    await waitFor(() => {
      expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note' }).value).toBe('');
    });
  });

  it('says the status was not saved and keeps the form when the server fails', async () => {
    vi.mocked(addEventAction).mockResolvedValue({ errors: { form: ApplicationEventErrorEnum.FAILED }, saved: 0 });
    renderWithProviders(<ApplicationHistory applicationId={12} events={EVENTS} />);

    await pickStatus('Rejected');
    await userEvent.type(screen.getByRole('textbox', { name: 'Note' }), 'no reason given');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('The status was not saved — try again')).toBeDefined();
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note' }).value).toBe('no reason given');
  });

  it('refuses a note past the limit, naming it', async () => {
    renderWithProviders(<ApplicationHistory applicationId={12} events={EVENTS} />);

    await pickStatus('Offer');
    fireEvent.change(screen.getByRole('textbox', { name: 'Note' }), { target: { value: 'a'.repeat(2001) } });
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('At most 2000 characters')).toBeDefined();
    expect(addEventAction).not.toHaveBeenCalled();
  });
});
