import { LINKEDIN_LINK_RULE } from '../links/linkedin.link-rule.js';
import { jobMailLinkRule } from './job-mail-link.helper.js';
import { withoutTracking } from './job-mail-url.helper.js';

/**
 * Query parameter LinkedIn keeps the id of the vacancy open beside a list in
 *
 * @type {string}
 */
const LINKEDIN_OPEN_JOB_PARAM = 'currentJobId';

/**
 * The canonical link of the vacancy LinkedIn shows beside a list; undefined when none is open
 *
 * @param {URL} url
 *
 * @returns {string | undefined}
 */
function linkedInOpenJobURL(url: URL): string | undefined {
  const jobId = url.searchParams.get(LINKEDIN_OPEN_JOB_PARAM);

  return jobId ? LINKEDIN_LINK_RULE.canonicalURL(new URL(`/jobs/view/${encodeURIComponent(jobId)}/`, url), '') : undefined;
}

/**
 * The address a vacancy the owner has open in a tab is stored by: canonical for a site the crawler never opens, the
 * same as its link in a job mail; without tracking, a user name and a password for any other site. Undefined for a
 * page of LinkedIn or Glassdoor that names no vacancy
 *
 * @param {string} address Address of the tab
 *
 * @returns {string | undefined}
 */
export function openedVacancyURL(address: string): string | undefined {
  const url = URL.parse(address);

  if (!url) {
    return undefined;
  }

  const rule = jobMailLinkRule(address);

  if (!rule.noFetch) {
    url.username = '';
    url.password = '';

    return withoutTracking(url);
  }

  return rule.canonicalURL(url, '') ?? (rule === LINKEDIN_LINK_RULE ? linkedInOpenJobURL(url) : undefined);
}
