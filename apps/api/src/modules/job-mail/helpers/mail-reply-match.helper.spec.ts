import { describe, expect, it } from 'vitest';

import { SourceFetchModeEnum } from '@job-agent/shared';

import type { IMailReplyCandidate, IMailReplyClues } from '../interfaces/mail-reply-match.interface.js';
import { matchMailReply, registrableDomain } from './mail-reply-match.helper.js';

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
    title: 'Senior Backend Engineer',
    vacancyURL: 'https://careers.northwind.example/jobs/7',
    sourceURL: 'https://careers.northwind.example/jobs',
    sourceFetchMode: SourceFetchModeEnum.HTML,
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
  return { company: null, position: null, senderName: null, senderDomain: 'mailer.example.org', ...changes };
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
});
