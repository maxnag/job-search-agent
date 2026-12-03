import { SourceFetchModeEnum } from '@job-agent/shared';

import { parseATSBoard } from '../../ats/helpers/a-t-s-board.helper.js';
import { normalizeCompany } from '../../vacancies/helpers/vacancy-key.helper.js';
import type { SourceRowType } from '../interfaces/source-row.interface.js';

/**
 * Path segments a site keeps its vacancies under
 *
 * @type {ReadonlySet<string>}
 */
const VACANCY_SEGMENTS: ReadonlySet<string> = new Set([
  'job',
  'jobs',
  'position',
  'positions',
  'career',
  'careers',
  'vacancy',
  'vacancies'
]);

/**
 * Second-level parts of a country domain: `acme.co.il` is named by the part before them
 *
 * @type {ReadonlySet<string>}
 */
const COUNTRY_DOMAIN_PARTS: ReadonlySet<string> = new Set(['co', 'com', 'org', 'net', 'ac', 'gov']);

/**
 * A company name as one word, so that `Acme Labs` and the domain name `acmelabs` are equal
 *
 * @param {string} name
 *
 * @returns {string}
 */
function companyWord(name: string): string {
  return normalizeCompany(name).replaceAll(' ', '');
}

/**
 * Host of a company's own site; undefined for a board of an applicant tracking system, which many companies share
 *
 * @param {string} url
 *
 * @returns {string | undefined}
 */
function companyHost(url: string): string | undefined {
  if (parseATSBoard(url)) {
    return undefined;
  }

  return (
    URL.parse(url)
      ?.hostname.toLowerCase()
      .replace(/^www\./, '') || undefined
  );
}

/**
 * The name in a host: `acme` of `careers.acme.com` and of `acme.co.il`
 *
 * @param {string | undefined} host
 *
 * @returns {string | undefined}
 */
function domainWord(host: string | undefined): string | undefined {
  const labels = host?.split('.') ?? [];
  const isCountryDomain = labels.length > 2 && COUNTRY_DOMAIN_PARTS.has(labels.at(-2) ?? '');
  const label = labels.at(isCountryDomain ? -3 : -2);

  return label === undefined ? undefined : companyWord(label);
}

/**
 * Sources that look like the same company as a source: the same site, the same company name, or the name of one is
 * the domain name of the other. Senders of job alerts are no career pages
 *
 * @param {SourceRowType} source
 * @param {readonly SourceRowType[]} sources
 *
 * @returns {SourceRowType[]}
 */
export function similarSources(source: SourceRowType, sources: readonly SourceRowType[]): SourceRowType[] {
  const host = companyHost(source.source_url);
  const name = companyWord(source.source_name);
  const domain = domainWord(host);

  return sources.filter(other => {
    if (other.source_id === source.source_id || other.source_fetch_mode === SourceFetchModeEnum.JOB_MAIL) {
      return false;
    }

    const otherHost = companyHost(other.source_url);
    const otherName = companyWord(other.source_name);
    const isSameHost = host !== undefined && host === otherHost;
    const isSameName = name !== '' && (name === otherName || name === domainWord(otherHost));
    const isNamedByDomain = otherName !== '' && otherName === domain;

    return isSameHost || isSameName || isNamedByDomain;
  });
}

/**
 * Whether a link looks like one vacancy rather than a list: a segment with a digit follows a segment vacancies are
 * kept under. A guess by the address alone
 *
 * @param {string} url
 *
 * @returns {boolean}
 */
export function looksLikePosting(url: string): boolean {
  const segments = (URL.parse(url)?.pathname ?? '').toLowerCase().split('/');
  const first = segments.findIndex(segment => VACANCY_SEGMENTS.has(segment));

  return first !== -1 && segments.slice(first + 1).some(segment => /\d/.test(segment));
}
