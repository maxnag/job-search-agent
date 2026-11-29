import { ApplicationChannelEnum } from '@job-agent/shared';

/**
 * Hosts of LinkedIn
 *
 * @type {readonly string[]}
 */
const LINKEDIN_HOSTS: readonly string[] = ['linkedin.com'];

/**
 * Hosts of the job sites where one applies through an account of one's own
 *
 * @type {readonly string[]}
 */
const PLATFORM_HOSTS: readonly string[] = [
  'alljobs.co.il',
  'drushim.co.il',
  'jobmaster.co.il',
  'djinni.co',
  'dou.ua',
  'work.ua',
  'robota.ua',
  'myworkdayjobs.com',
  'indeed.com',
  'glassdoor.com'
];

/**
 * The host of an address is one of the hosts, or a subdomain of one
 *
 * @param {string} url
 * @param {readonly string[]} hosts
 *
 * @returns {boolean}
 */
function isOn(url: string, hosts: readonly string[]): boolean {
  const host = URL.parse(url)?.hostname.toLowerCase() ?? '';

  return hosts.some(known => host === known || host.endsWith(`.${known}`));
}

/**
 * The channel an application most likely goes through, by the address the owner applies on, for the owner to confirm:
 * LinkedIn — LinkedIn; a job site with an account (AllJobs, Djinni, Workday…) — a platform; any other address — the
 * site of the company or of its ATS board — a form on the site
 *
 * @param {string} applyURL
 *
 * @returns {ApplicationChannelEnum}
 */
export function suggestChannel(applyURL: string): ApplicationChannelEnum {
  if (isOn(applyURL, LINKEDIN_HOSTS)) {
    return ApplicationChannelEnum.LINKEDIN;
  }

  if (isOn(applyURL, PLATFORM_HOSTS)) {
    return ApplicationChannelEnum.PLATFORM;
  }

  return ApplicationChannelEnum.FORM;
}
