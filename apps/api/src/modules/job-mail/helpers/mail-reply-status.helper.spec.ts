import { describe, expect, it } from 'vitest';

import { MailReplyKindEnum } from '@job-agent/shared';

import { mailReplyEvent, mailReplyIsNews, mailReplyNote, mailReplyOutcome, mailReplyStatus } from './mail-reply-status.helper.js';

describe('mailReplyStatus', () => {
  it.each([
    [MailReplyKindEnum.RECEIVED, 'responded'],
    [MailReplyKindEnum.REJECTED, 'rejected'],
    [MailReplyKindEnum.INTERVIEW, 'interview'],
    [MailReplyKindEnum.ASSIGNMENT, 'interview'],
    [MailReplyKindEnum.OFFER, 'offer']
  ])('writes the status the reply names: %s → %s', (kind, status) => {
    expect(mailReplyStatus(kind) as string).toBe(status);
  });

  it('writes no status for any other reply', () => {
    expect(mailReplyStatus(MailReplyKindEnum.OTHER)).toBeNull();
  });
});

describe('mailReplyIsNews', () => {
  it.each([
    MailReplyKindEnum.REJECTED,
    MailReplyKindEnum.INTERVIEW,
    MailReplyKindEnum.ASSIGNMENT,
    MailReplyKindEnum.OFFER,
    MailReplyKindEnum.OTHER
  ])('is news to the owner: %s', kind => {
    expect(mailReplyIsNews(kind)).toBe(true);
  });

  it('is no news when it only confirms the application arrived', () => {
    expect(mailReplyIsNews(MailReplyKindEnum.RECEIVED)).toBe(false);
  });
});

describe('mailReplyNote', () => {
  it('is what they said, with the day they set', () => {
    expect(mailReplyNote('Invited to a call', '2026-12-08')).toBe('Invited to a call (2026-12-08)');
  });

  it('is only what they said without a day', () => {
    expect(mailReplyNote('Application received', null)).toBe('Application received');
  });
});

describe('mailReplyEvent', () => {
  const source = {
    applicationId: 3,
    jobMailMessageId: 9,
    kind: MailReplyKindEnum.INTERVIEW,
    summary: 'They invite you to a call',
    eventDate: '2026-12-01',
    receivedAt: new Date('2026-11-25T10:00:00Z')
  };

  it('writes the status of the reply on the day of the e-mail, from the mail, taking the mark opened off', () => {
    expect(mailReplyEvent(source)).toEqual({
      applicationId: 3,
      status: 'interview',
      at: '2026-11-25',
      note: 'They invite you to a call (2026-12-01)',
      source: 'mail',
      jobMailMessageId: 9,
      unview: true
    });
  });

  it('leaves the mark opened on a confirmation', () => {
    expect(mailReplyEvent({ ...source, kind: MailReplyKindEnum.RECEIVED })?.unview).toBe(false);
  });

  it('writes nothing for a reply that names no status', () => {
    expect(mailReplyEvent({ ...source, kind: MailReplyKindEnum.OTHER })).toBeNull();
  });
});

describe('mailReplyOutcome', () => {
  const reply = { kind: MailReplyKindEnum.REJECTED, company: 'Northwind', position: null };

  it('is processed when its application was found, whatever it says', () => {
    expect(mailReplyOutcome({ ...reply, kind: MailReplyKindEnum.OTHER }, true) as string).toBe('processed');
  });

  it.each([
    ['a company', { company: 'Northwind', position: null }],
    ['a position', { company: null, position: 'Data Engineer' }]
  ])('waits for the owner when it names %s and no application fits', (_case, named) => {
    expect(mailReplyOutcome({ ...reply, ...named }, false) as string).toBe('unmatched');
  });

  it('is set aside when it is about a new position', () => {
    expect(mailReplyOutcome({ ...reply, kind: MailReplyKindEnum.OTHER }, false) as string).toBe('dismissed');
  });

  it('is set aside when it names neither a company nor a position', () => {
    expect(mailReplyOutcome({ ...reply, company: null }, false) as string).toBe('dismissed');
  });
});
