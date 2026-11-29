import { describe, expect, it } from 'vitest';

import { ApplicationChannelEnum } from '@job-agent/shared';

import { suggestChannel } from './suggest-channel.helper.js';

describe('suggestChannel', () => {
  it.each([
    ['LinkedIn', 'https://linkedin.com/jobs/view/7'],
    ['a subdomain of LinkedIn', 'https://www.linkedin.com/jobs/view/7'],
    ['a country host of LinkedIn in capitals', 'https://IL.LinkedIn.com/jobs/view/7']
  ])('suggests linkedin for %s', (_case, url) => {
    expect(suggestChannel(url)).toBe(ApplicationChannelEnum.LINKEDIN);
  });

  it.each([
    ['AllJobs', 'https://www.alljobs.co.il/Search/UploadSingle.aspx?JobID=7'],
    ['Drushim', 'https://www.drushim.co.il/job/7'],
    ['JobMaster', 'https://www.jobmaster.co.il/jobs/7'],
    ['Djinni', 'https://djinni.co/jobs/7'],
    ['DOU', 'https://jobs.dou.ua/companies/northwind/vacancies/7'],
    ['Work.ua', 'https://www.work.ua/jobs/7'],
    ['Robota.ua', 'https://robota.ua/company7/vacancy7'],
    ['a Workday board', 'https://northwind.wd3.myworkdayjobs.com/careers/job/7'],
    ['Indeed', 'https://il.indeed.com/viewjob?jk=7'],
    ['Glassdoor', 'https://www.glassdoor.com/job-listing/7']
  ])('suggests platform for %s', (_case, url) => {
    expect(suggestChannel(url)).toBe(ApplicationChannelEnum.PLATFORM);
  });

  it.each([
    ['a career page of the company', 'https://careers.example.com/jobs/7'],
    ['an ATS board', 'https://boards.greenhouse.io/northwind/jobs/7'],
    ['a host that only ends like a platform', 'https://notdou.ua/jobs/7'],
    ['a platform name in the path only', 'https://careers.example.com/linkedin.com/7'],
    ['an address that is no URL', 'not a link']
  ])('suggests form for %s', (_case, url) => {
    expect(suggestChannel(url)).toBe(ApplicationChannelEnum.FORM);
  });
});
