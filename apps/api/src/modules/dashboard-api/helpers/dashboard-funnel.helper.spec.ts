import { describe, expect, it } from 'vitest';

import type { ApplicationStatusEnum, VacancyActionKindEnum } from '@job-agent/shared';

import type { IDashboardFunnelRow } from '../interfaces/dashboard-row.interface.js';
import { funnelLinks } from './dashboard-funnel.helper.js';

/**
 * A group of vacancies: fitting, open, no choice, no application — changed by the fields given
 *
 * @param {Partial<IDashboardFunnelRow>} fields
 *
 * @returns {IDashboardFunnelRow}
 */
function row(fields: Partial<IDashboardFunnelRow>): IDashboardFunnelRow {
  return {
    screened: false,
    closed: false,
    hasVerdict: true,
    matched: true,
    lastAction: null,
    status: null,
    answered: false,
    autoReplied: false,
    interview: false,
    offer: false,
    rejected: false,
    count: 1,
    ...fields
  };
}

/**
 * An application of a fitting vacancy, changed by the fields given
 *
 * @param {string} status
 * @param {Partial<IDashboardFunnelRow>} fields
 *
 * @returns {IDashboardFunnelRow}
 */
function applied(status: string, fields: Partial<IDashboardFunnelRow> = {}): IDashboardFunnelRow {
  return row({ status: status as ApplicationStatusEnum, ...fields });
}

/**
 * The flows as `source>target=value`, for a short comparison
 *
 * @param {IDashboardFunnelRow[]} rows
 *
 * @returns {string[]}
 */
function flows(rows: IDashboardFunnelRow[]): string[] {
  return funnelLinks(rows).map(link => `${link.source}>${link.target}=${link.value}`);
}

describe('funnelLinks', () => {
  it('sends the found vacancies by verdict: screened out, no verdict, not fitting, fitting', () => {
    expect(
      flows([
        row({ screened: true, hasVerdict: false, matched: false, count: 5 }),
        row({ hasVerdict: false, matched: false, count: 2 }),
        row({ matched: false, count: 3 }),
        row({ count: 4 })
      ])
    ).toEqual(['found>screened_out=5', 'found>no_verdict=2', 'found>no_fit=3', 'found>matched=4', 'matched>no_choice=4']);
  });

  it.each([
    ['interested', false, 'interested'],
    ['skipped', false, 'skipped'],
    ['skipped', true, 'skipped'],
    ['interested', true, 'closed'],
    [null, true, 'closed'],
    [null, false, 'no_choice']
  ])('takes a fitting vacancy with no application and the choice %s, closed %s, to %s', (lastAction, closed, node) => {
    expect(flows([row({ lastAction: lastAction as VacancyActionKindEnum | null, closed })])).toEqual([
      'found>matched=1',
      `matched>${node}=1`
    ]);
  });

  it('lets an application flow into applied from any verdict, even a screened-out vacancy', () => {
    expect(
      flows([
        applied('applied', { screened: true, hasVerdict: false, matched: false }),
        applied('applied', { hasVerdict: false, matched: false }),
        applied('applied', { matched: false })
      ])
    ).toEqual([
      'found>screened_out=1',
      'found>no_verdict=1',
      'found>no_fit=1',
      'screened_out>applied=1',
      'no_verdict>applied=1',
      'no_fit>applied=1',
      'applied>no_answer=3'
    ]);
  });

  it('tells an application with only an automatic receipt from one with nothing and a withdrawn one', () => {
    expect(
      flows([applied('applied'), applied('responded', { autoReplied: true, count: 2 }), applied('withdrawn', { autoReplied: true })])
    ).toEqual(['found>matched=4', 'matched>applied=4', 'applied>no_answer=1', 'applied>auto_reply=2', 'applied>withdrawn=1']);
  });

  it('ends an answered application refused, withdrawn or still waiting', () => {
    expect(
      flows([
        applied('rejected', { answered: true, rejected: true }),
        applied('withdrawn', { answered: true, rejected: false }),
        applied('interview', { answered: true, interview: true })
      ])
    ).toEqual([
      'found>matched=3',
      'matched>applied=3',
      'applied>answered=3',
      'answered>interview=1',
      'answered>rejected=1',
      'answered>withdrawn=1',
      'interview>waiting=1'
    ]);
  });

  it('counts an offer as an interview and an answer, even with no such events', () => {
    expect(flows([applied('offer', { answered: true, interview: true, offer: true })])).toEqual([
      'found>matched=1',
      'matched>applied=1',
      'applied>answered=1',
      'answered>interview=1',
      'interview>offer=1'
    ]);
  });

  it('sums the groups of one flow and leaves no empty flow', () => {
    expect(flows([row({ count: 2 }), row({ count: 3 }), row({ matched: false, count: 0 })])).toEqual([
      'found>matched=5',
      'matched>no_choice=5'
    ]);
  });

  it('gives no flow for no vacancy', () => {
    expect(funnelLinks([])).toEqual([]);
  });
});
