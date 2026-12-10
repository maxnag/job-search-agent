import { load } from 'cheerio';

import { postingHTML } from '../../ats/helpers/posting-h-t-m-l.helper.js';
import type { JobPostingJSONLDType } from '../schemas/job-posting-json-ld.schema.js';
import { jobPostingJSONLD } from './job-posting-json-ld.helper.js';

/**
 * A description whose markup is escaped once more — `&lt;p&gt;` instead of `<p>`
 *
 * @type {RegExp}
 */
const ESCAPED_MARKUP = /&lt;\/?[a-z]/i;

/**
 * The posting a page describes in its JSON-LD (`JobPosting` of schema.org, alone, in a list or in `@graph`) as the HTML
 * the boards give — title, company, place and employment type, then the description; `undefined` when the page has none
 * or its JSON is broken. Single-page boards (Ashby and others) fill it in the HTML before any script runs.
 * `jobLocationType` is left out: boards mark a hybrid position `TELECOMMUTE`, and the work mode comes from the description
 *
 * @param {string} html
 *
 * @returns {string | undefined}
 */
export function jobPostingHTML(html: string): string | undefined {
  const posting = jobPostingJSONLD(html);

  if (!posting) {
    return undefined;
  }

  return postingHTML(
    [posting.title, posting.hiringOrganization?.name, places(posting).join('; '), texts(posting.employmentType).join(', ')],
    [descriptionHTML(posting.description)]
  );
}

/**
 * A text or a list of texts as a list
 *
 * @param {string | string[] | undefined} value
 *
 * @returns {string[]}
 */
function texts(value: string | string[] | undefined): string[] {
  return (Array.isArray(value) ? value : [value]).filter((text): text is string => !!text?.trim());
}

/**
 * The places of the posting — city, region and country of each
 *
 * @param {JobPostingJSONLDType} posting
 *
 * @returns {string[]}
 */
function places(posting: JobPostingJSONLDType): string[] {
  const locations = Array.isArray(posting.jobLocation) ? posting.jobLocation : [posting.jobLocation];

  return locations
    .map(location => location?.address)
    .map(address => {
      if (typeof address !== 'object') {
        return address;
      }

      const country = typeof address.addressCountry === 'object' ? address.addressCountry.name : address.addressCountry;

      return [...new Set([...texts(address.addressLocality), ...texts([address.addressRegion ?? '', country ?? ''])])].join(', ');
    })
    .filter((place): place is string => !!place?.trim());
}

/**
 * The description as markup — unescaped when the page escaped it once more
 *
 * @param {string | undefined} description
 *
 * @returns {string}
 */
function descriptionHTML(description: string | undefined): string {
  if (!description) {
    return '';
  }

  return ESCAPED_MARKUP.test(description) ? load(description).text() : description;
}
