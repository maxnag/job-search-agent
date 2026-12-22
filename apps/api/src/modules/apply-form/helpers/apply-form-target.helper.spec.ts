import { describe, expect, it } from 'vitest';

import { ATSKindEnum, ATSRegionEnum, SourceFetchModeEnum } from '@job-agent/shared';

import type { IApplyFormVacancy } from '../interfaces/apply-form-target.interface.js';
import { applyFormTarget, applyFormURL } from './apply-form-target.helper.js';

const CAREER_PAGE: IApplyFormVacancy = {
  url: 'https://careers.northwind.example/jobs/backend-developer',
  textURL: null,
  externalId: null,
  sourceURL: 'https://careers.northwind.example/jobs',
  sourceMode: SourceFetchModeEnum.HTML
};

describe('applyFormTarget', () => {
  it('opens the form of the posting a board source read', () => {
    expect(
      applyFormTarget({
        ...CAREER_PAGE,
        url: 'https://job-boards.greenhouse.io/northwind/jobs/4012345?gh_src=feed',
        externalId: '4012345',
        sourceURL: 'https://job-boards.greenhouse.io/northwind',
        sourceMode: SourceFetchModeEnum.ATS
      })
    ).toEqual({ kind: ATSKindEnum.GREENHOUSE, url: 'https://job-boards.greenhouse.io/northwind/jobs/4012345' });
  });

  it('reads the posting from the link of a board source whose id is not one', () => {
    expect(
      applyFormTarget({
        ...CAREER_PAGE,
        url: 'https://jobs.lever.co/Contoso/1c2d3e4f',
        externalId: '../1c2d3e4f',
        sourceURL: 'https://jobs.lever.co/Contoso',
        sourceMode: SourceFetchModeEnum.ATS
      })
    ).toEqual({ kind: ATSKindEnum.LEVER, url: 'https://jobs.lever.co/Contoso/1c2d3e4f/apply' });
  });

  it('opens the copy on a board of a vacancy from an e-mail', () => {
    expect(
      applyFormTarget({
        ...CAREER_PAGE,
        url: 'https://www.linkedin.com/jobs/view/1',
        textURL: 'https://www.comeet.com/jobs/fabrikam/A1.00B/backend-engineer/C2.D41',
        sourceURL: 'https://mail.example.com',
        sourceMode: SourceFetchModeEnum.JOB_MAIL
      })
    ).toEqual({ kind: ATSKindEnum.COMEET, url: 'https://www.comeet.com/jobs/fabrikam/A1.00B/position/C2.D41' });
  });

  it.each([SourceFetchModeEnum.HTML, SourceFetchModeEnum.RENDERED])(
    'opens the page itself of a %s career page — its embedded form is found there',
    sourceMode => {
      expect(applyFormTarget({ ...CAREER_PAGE, sourceMode })).toEqual({ kind: null, url: CAREER_PAGE.url });
    }
  );

  it('opens the page of a position on a board whose form no filler knows', () => {
    const url = 'https://apply.workable.com/fabrikam/j/A1B2C3/';

    expect(
      applyFormTarget({
        ...CAREER_PAGE,
        url,
        externalId: 'A1B2C3',
        sourceURL: 'https://apply.workable.com/fabrikam',
        sourceMode: SourceFetchModeEnum.ATS
      })
    ).toEqual({ kind: null, url });
  });

  it.each([
    [
      'an e-mail vacancy with a copy on a board whose form no filler knows',
      {
        ...CAREER_PAGE,
        url: 'https://www.linkedin.com/jobs/view/1',
        textURL: 'https://apply.workable.com/fabrikam/j/A1B2C3/',
        sourceMode: SourceFetchModeEnum.JOB_MAIL
      }
    ],
    ['a career page over plain http', { ...CAREER_PAGE, url: 'http://careers.northwind.example/jobs/backend-developer' }],
    [
      'an e-mail vacancy with no copy on a board',
      { ...CAREER_PAGE, url: 'https://www.linkedin.com/jobs/view/1', sourceMode: SourceFetchModeEnum.JOB_MAIL }
    ]
  ])('has no form for %s', (_case, vacancy) => {
    expect(applyFormTarget(vacancy)).toBeUndefined();
  });
});

describe('applyFormURL', () => {
  it.each([
    [ATSKindEnum.GREENHOUSE, 'northwind', '4012345', 'https://job-boards.greenhouse.io/northwind/jobs/4012345'],
    [ATSKindEnum.LEVER, 'Contoso', '1c2d3e4f', 'https://jobs.lever.co/Contoso/1c2d3e4f/apply'],
    [ATSKindEnum.COMEET, 'fabrikam/A1.00B', 'C2.D41', 'https://www.comeet.com/jobs/fabrikam/A1.00B/position/C2.D41']
  ])('builds the form address of a %s posting', (kind, board, externalId, url) => {
    expect(applyFormURL({ kind, board, region: ATSRegionEnum.MAIN, externalId })).toBe(url);
  });

  it('builds the form address of a Lever posting of the EU region on its host', () => {
    expect(applyFormURL({ kind: ATSKindEnum.LEVER, board: 'Contoso', region: ATSRegionEnum.EU, externalId: '1c2d3e4f' })).toBe(
      'https://jobs.eu.lever.co/Contoso/1c2d3e4f/apply'
    );
  });

  it('has no form address for a system no filler knows', () => {
    expect(
      applyFormURL({ kind: ATSKindEnum.WORKABLE, board: 'fabrikam', region: ATSRegionEnum.MAIN, externalId: 'A1B2C3' })
    ).toBeUndefined();
  });

  it('escapes what would leave the path', () => {
    expect(applyFormURL({ kind: ATSKindEnum.LEVER, board: 'a?b', region: ATSRegionEnum.MAIN, externalId: 'c#d' })).toBe(
      'https://jobs.lever.co/a%3Fb/c%23d/apply'
    );
  });
});
