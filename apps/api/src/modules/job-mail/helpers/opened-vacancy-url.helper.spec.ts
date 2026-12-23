import { describe, expect, it } from 'vitest';

import { openedVacancyURL } from './opened-vacancy-url.helper.js';

describe('openedVacancyURL', () => {
  it.each([
    ['its own page', 'https://www.linkedin.com/jobs/view/data-engineer-at-northwind-555/?trk=x'],
    ['beside a list', 'https://www.linkedin.com/jobs/search/?currentJobId=555&keywords=data']
  ])('gives a LinkedIn vacancy on %s one address', (_name, address) => {
    expect(openedVacancyURL(address)).toBe('https://www.linkedin.com/jobs/view/555/');
  });

  it('gives a Glassdoor vacancy the address of its link in a job mail', () => {
    expect(openedVacancyURL('https://www.glassdoor.com/job-listing/data-engineer.htm?jl=77&src=x')).toBe(
      'https://www.glassdoor.com/job-listing/index.htm?jl=77'
    );
  });

  it.each([
    'https://www.linkedin.com/feed/',
    'https://www.linkedin.com/jobs/search/?currentJobId=abc',
    'https://www.linkedin.com/jobs/search/?currentJobId=..%2F..%2F555',
    'https://www.glassdoor.com/Job/index.htm',
    'not an address'
  ])('gives nothing for %s', address => {
    expect(openedVacancyURL(address)).toBeUndefined();
  });

  it('drops the tracking, the fragment, the user name and the password of any other address', () => {
    const url = new URL('https://jobs.board.example/northwind/8?utm_source=x&id=1#apply');

    url.username = 'someone';
    url.password = 'something';

    expect(openedVacancyURL(url.href)).toBe('https://jobs.board.example/northwind/8?id=1');
  });
});
