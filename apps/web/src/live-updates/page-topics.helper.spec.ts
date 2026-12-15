import { describe, expect, it } from 'vitest';

import { UIChangeTopicEnum } from '@job-agent/shared';

import { isRecordPage, pageShowsTopic } from './page-topics.helper';

/**
 * A topic by its value on the wire
 *
 * @param {string} value
 *
 * @returns {UIChangeTopicEnum}
 */
const topic = (value: string): UIChangeTopicEnum => value as UIChangeTopicEnum;

describe('pageShowsTopic', () => {
  it.each([
    ['/', ['vacancies', 'applications', 'sources', 'viewed', 'job_mail']],
    ['', ['vacancies', 'applications', 'sources', 'viewed', 'job_mail']],
    ['/vacancies', ['vacancies', 'applications', 'viewed']],
    ['/applications', ['applications', 'viewed', 'job_mail']],
    ['/applications/mail-replies', ['applications', 'viewed', 'job_mail']],
    ['/companies', ['vacancies', 'sources', 'viewed']],
    ['/sources', ['sources', 'candidates']],
    ['/resumes', ['resumes']]
  ])('refreshes %s for exactly the topics %j', (pathname, shown) => {
    const all = ['vacancies', 'applications', 'sources', 'candidates', 'resumes', 'viewed', 'job_mail'];

    expect(all.filter(value => pageShowsTopic(pathname, topic(value)))).toEqual(shown);
  });

  it('reads the section of a page deeper in it', () => {
    expect(pageShowsTopic('/vacancies/12', topic('vacancies'))).toBe(true);
    expect(pageShowsTopic('/companies/northwind', topic('sources'))).toBe(true);
  });

  it.each(['/settings', '/unknown/vacancies'])('refreshes %j for no topic', pathname => {
    expect(pageShowsTopic(pathname, topic('vacancies'))).toBe(false);
  });
});

describe('isRecordPage', () => {
  it.each(['/vacancies/12', '/applications/7', '/companies/northwind'])('takes %s for the page of a record', pathname => {
    expect(isRecordPage(pathname)).toBe(true);
  });

  it.each(['/vacancies', '/applications', '/applications/mail-replies', '/companies', '/sources/3', '/resumes', '/', ''])(
    'takes %j for no record',
    pathname => {
      expect(isRecordPage(pathname)).toBe(false);
    }
  );
});
