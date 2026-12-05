import { describe, expect, it } from 'vitest';

import { MailReplyKindEnum } from '@job-agent/shared';

import { mailReplyNote, mailReplyStatus } from './mail-reply-status.helper.js';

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

describe('mailReplyNote', () => {
  it('is what they said, with the day they set', () => {
    expect(mailReplyNote('Invited to a call', '2026-12-08')).toBe('Invited to a call (2026-12-08)');
  });

  it('is only what they said without a day', () => {
    expect(mailReplyNote('Application received', null)).toBe('Application received');
  });
});
