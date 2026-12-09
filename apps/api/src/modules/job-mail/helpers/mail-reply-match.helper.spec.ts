import { describe, expect, it } from 'vitest';

import { SourceFetchModeEnum } from '@job-agent/shared';

import type { IMailReplyCandidate, IMailReplyClues } from '../interfaces/mail-reply-match.interface.js';
import { isCompanySender, isSharedDomain, matchMailReply, registrableDomain } from './mail-reply-match.helper.js';

/**
 * Milliseconds in a day
 *
 * @type {number}
 */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * An application of a fictional company
 *
 * @param {Partial<IMailReplyCandidate>} changes
 *
 * @returns {IMailReplyCandidate}
 */
function candidate(changes: Partial<IMailReplyCandidate> = {}): IMailReplyCandidate {
  return {
    applicationId: 1,
    vacancyId: 11,
    company: 'Northwind Ltd',
    companyKey: 'northwind',
    title: 'Senior Backend Engineer',
    vacancyURL: 'https://careers.northwind.example/jobs/7',
    sourceURL: 'https://careers.northwind.example/jobs',
    sourceFetchMode: SourceFetchModeEnum.HTML,
    appliedAt: new Date('2026-11-20T10:00:00Z'),
    ...changes
  };
}

/**
 * Clues of a reply that names nothing
 *
 * @param {Partial<IMailReplyClues>} changes
 *
 * @returns {IMailReplyClues}
 */
function clues(changes: Partial<IMailReplyClues> = {}): IMailReplyClues {
  return {
    company: null,
    position: null,
    senderName: null,
    senderDomain: 'mailer.example.org',
    learnedCompanyKey: null,
    receivedAt: new Date('2026-11-25T10:00:00Z'),
    windowMs: 14 * DAY_MS,
    ...changes
  };
}

/**
 * Ids of the application found and of the fitting ones
 *
 * @param {IMailReplyClues} replyClues
 * @param {readonly IMailReplyCandidate[]} candidates
 *
 * @returns {[number | null, number[]]}
 */
function ids(replyClues: IMailReplyClues, candidates: readonly IMailReplyCandidate[]): [number | null, number[]] {
  const match = matchMailReply(replyClues, candidates);

  return [match.application?.applicationId ?? null, match.fitting.map(fitting => fitting.applicationId)];
}

describe('registrableDomain', () => {
  it.each([
    ['joinus.guesty.example.com', 'example.com'],
    ['careers.northwind.co.il', 'northwind.co.il'],
    ['jobs.northwind.com.ua', 'northwind.com.ua'],
    ['Northwind.Example.', 'northwind.example'],
    ['northwind.io', 'northwind.io'],
    ['jobs.northwind.de', 'northwind.de']
  ])('%s → %s', (host, domain) => {
    expect(registrableDomain(host)).toBe(domain);
  });
});

describe('matchMailReply', () => {
  it('finds no application among none', () => {
    expect(ids(clues({ company: 'Northwind' }), [])).toEqual([null, []]);
  });

  it('finds the application of the company the e-mail names, legal suffix and case aside', () => {
    expect(ids(clues({ company: 'NORTHWIND' }), [candidate(), candidate({ applicationId: 2, company: 'Contoso' })])).toEqual([1, [1]]);
  });

  it('finds it when one name holds the other: "Northwind Labs" and "Northwind"', () => {
    expect(ids(clues({ company: 'Northwind Labs' }), [candidate()])).toEqual([1, [1]]);
    expect(ids(clues({ company: 'Northwind' }), [candidate({ company: 'Northwind Labs' })])).toEqual([1, [1]]);
  });

  it('finds it by the sender name that holds the company', () => {
    expect(ids(clues({ senderName: 'Northwind Recruiting Team' }), [candidate()])).toEqual([1, [1]]);
  });

  it('never takes a part of a word for the company', () => {
    expect(ids(clues({ company: 'Northwinds' }), [candidate()])).toEqual([null, []]);
  });

  it('finds the Comeet board by the subdomain of its notifications, dots and underscores alike', () => {
    const board = candidate({
      company: 'Contoso',
      vacancyURL: 'https://www.comeet.com/jobs/clover_labs/7A.00A/backend/0F.001',
      sourceURL: 'https://www.comeet.com/jobs/clover_labs/7A.00A'
    });

    expect(ids(clues({ senderDomain: 'clover.labs.comeet-notifications.com' }), [board])).toEqual([1, [1]]);
    expect(ids(clues({ senderDomain: 'other.comeet-notifications.com' }), [board])).toEqual([null, []]);
  });

  it('finds the application by the domain of the company itself', () => {
    expect(ids(clues({ senderDomain: 'joinus.northwind.example' }), [candidate()])).toEqual([1, [1]]);
  });

  it('never ties by the domain of a job board or a tracking system', () => {
    const fromBoard = candidate({
      vacancyURL: 'https://www.linkedin.com/jobs/view/7',
      sourceURL: 'mailto:@linkedin.com',
      sourceFetchMode: SourceFetchModeEnum.JOB_MAIL
    });
    const onLever = candidate({
      applicationId: 2,
      vacancyURL: 'https://jobs.lever.co/northwind/7',
      sourceURL: 'https://jobs.lever.co/northwind'
    });

    expect(ids(clues({ senderDomain: 'linkedin.com' }), [fromBoard])).toEqual([null, []]);
    expect(ids(clues({ senderDomain: 'hire.lever.co' }), [onLever])).toEqual([null, []]);
  });

  it('never ties by the sender domain of a job alert source', () => {
    const fromAlert = candidate({
      vacancyURL: 'https://jobs.example.org/job/7',
      sourceURL: 'mailto:@alerts.example.org',
      sourceFetchMode: SourceFetchModeEnum.JOB_MAIL
    });

    expect(ids(clues({ senderDomain: 'alerts.example.org' }), [fromAlert])).toEqual([null, []]);
  });

  it('ties a vacancy of a job alert by the domain of the company it is posted on', () => {
    const fromAlert = candidate({
      vacancyURL: 'https://jobs.northwind.example/job/7',
      sourceURL: 'mailto:@alerts.example.org',
      sourceFetchMode: SourceFetchModeEnum.JOB_MAIL
    });

    expect(ids(clues({ senderDomain: 'workday.northwind.example' }), [fromAlert])).toEqual([1, [1]]);
  });

  it('tells two applications of one company apart by the position', () => {
    const both = [candidate(), candidate({ applicationId: 2, title: 'Full Stack Tech Lead' })];

    expect(ids(clues({ company: 'Northwind', position: 'Full Stack Tech Lead' }), both)).toEqual([2, [1, 2]]);
    expect(ids(clues({ company: 'Northwind', position: 'Senior Backend Engineer (Tel Aviv)' }), both)).toEqual([1, [1, 2]]);
  });

  it('chooses none of two when the e-mail names no position, or one that fits both or neither', () => {
    const both = [candidate(), candidate({ applicationId: 2, title: 'Senior Backend Engineer, Payments' })];

    expect(ids(clues({ company: 'Northwind' }), both)).toEqual([null, [1, 2]]);
    expect(ids(clues({ company: 'Northwind', position: 'Senior Backend Engineer' }), both)).toEqual([null, [1, 2]]);
    expect(ids(clues({ company: 'Northwind', position: 'Designer' }), both)).toEqual([null, [1, 2]]);
  });

  it('ties by the company the owner tied a reply from this sender domain to before', () => {
    const other = candidate({ applicationId: 2, company: 'Contoso', companyKey: 'contoso', vacancyURL: 'https://contoso.example/7' });

    expect(ids(clues({ learnedCompanyKey: 'contoso' }), [candidate(), other])).toEqual([2, [2]]);
    expect(ids(clues({ learnedCompanyKey: 'fabrikam' }), [candidate(), other])).toEqual([null, []]);
  });

  it('tells two applications apart by the window of the e-mail when the position does not', () => {
    const recent = candidate({ applicationId: 2, title: 'Data Engineer', appliedAt: new Date('2026-11-20T10:00:00Z') });
    const old = candidate({ applicationId: 3, title: 'Data Engineer', appliedAt: new Date('2026-10-01T10:00:00Z') });

    expect(ids(clues({ company: 'Northwind' }), [recent, old])).toEqual([2, [2, 3]]);
    expect(ids(clues({ company: 'Northwind', position: 'Data Engineer' }), [recent, old])).toEqual([2, [2, 3]]);
  });

  it('counts the window from both sides of the e-mail, its edge inside', () => {
    const receivedAt = new Date('2026-11-25T10:00:00Z');
    const atEdge = candidate({ applicationId: 2, appliedAt: new Date(receivedAt.getTime() - 14 * DAY_MS) });
    const pastEdge = candidate({ applicationId: 3, appliedAt: new Date(receivedAt.getTime() - 14 * DAY_MS - 1) });
    const after = candidate({ applicationId: 4, appliedAt: new Date(receivedAt.getTime() + DAY_MS) });

    expect(ids(clues({ company: 'Northwind', receivedAt }), [atEdge, pastEdge])).toEqual([2, [2, 3]]);
    expect(ids(clues({ company: 'Northwind', receivedAt }), [pastEdge, after])).toEqual([4, [3, 4]]);

    const farAfter = candidate({ applicationId: 5, appliedAt: new Date(receivedAt.getTime() + 14 * DAY_MS + 1) });

    expect(ids(clues({ company: 'Northwind', receivedAt }), [atEdge, farAfter])).toEqual([2, [2, 5]]);
  });

  it('chooses none when the window holds both or neither', () => {
    const both = [candidate(), candidate({ applicationId: 2, appliedAt: new Date('2026-11-24T10:00:00Z') })];
    const neither = [
      candidate({ appliedAt: new Date('2026-09-01T10:00:00Z') }),
      candidate({ applicationId: 2, appliedAt: new Date('2026-08-01T10:00:00Z') })
    ];

    expect(ids(clues({ company: 'Northwind' }), both)).toEqual([null, [1, 2]]);
    expect(ids(clues({ company: 'Northwind' }), neither)).toEqual([null, [1, 2]]);
  });

  it('prefers the position over the window', () => {
    const named = candidate({ title: 'Full Stack Tech Lead', appliedAt: new Date('2026-09-01T10:00:00Z') });
    const recent = candidate({ applicationId: 2, title: 'Senior Backend Engineer' });

    expect(ids(clues({ company: 'Northwind', position: 'Full Stack Tech Lead' }), [named, recent])).toEqual([1, [1, 2]]);
  });
});

describe('isCompanySender', () => {
  it('takes the domain of the vacancy for the company', () => {
    expect(isCompanySender(candidate({ sourceURL: 'https://jobs.lever.co/northwind' }), 'talent.northwind.example')).toBe(true);
  });

  it('takes the domain of the career page for the company', () => {
    expect(isCompanySender(candidate({ vacancyURL: 'https://jobs.lever.co/northwind/7' }), 'northwind.example')).toBe(true);
  });

  it('takes the Comeet notifications of the board for the company', () => {
    const board = candidate({
      vacancyURL: 'https://www.comeet.com/jobs/northwind/7A.00A/backend/0F.001',
      sourceURL: 'https://www.comeet.com/jobs/northwind/7A.00A'
    });

    expect(isCompanySender(board, 'northwind.comeet-notifications.com')).toBe(true);
  });

  it('never takes a shared domain for the company', () => {
    const onGreenhouse = candidate({
      vacancyURL: 'https://job-boards.greenhouse.io/northwind/jobs/7',
      sourceURL: 'https://job-boards.greenhouse.io/northwind'
    });

    expect(isCompanySender(onGreenhouse, 'us.greenhouse-mail.io')).toBe(false);
    expect(isCompanySender(candidate({ vacancyURL: 'https://mail.google.com/7' }), 'gmail.com')).toBe(false);
  });

  it('never takes the sender of the job alert a vacancy came from for the company', () => {
    const fromAlert = candidate({
      vacancyURL: 'https://alerts.example.org/job/7',
      sourceURL: 'mailto:@alerts.example.org',
      sourceFetchMode: SourceFetchModeEnum.JOB_MAIL
    });

    expect(isCompanySender(fromAlert, 'alerts.example.org')).toBe(false);
  });

  it('takes nothing for the company of another domain or of no address', () => {
    expect(isCompanySender(candidate(), 'contoso.example')).toBe(false);
    expect(isCompanySender(candidate(), '')).toBe(false);
  });
});

describe('isSharedDomain', () => {
  it.each([
    ['a job board', 'mail.linkedin.com', true],
    ['a mail service', 'gmail.com', true],
    ['a tracking system', 'greenhouse-mail.io', true],
    ['no domain', '', true],
    ['a company', 'hr.northwind.example', false]
  ])('tells %s', (_case, domain, shared) => {
    expect(isSharedDomain(domain)).toBe(shared);
  });
});
