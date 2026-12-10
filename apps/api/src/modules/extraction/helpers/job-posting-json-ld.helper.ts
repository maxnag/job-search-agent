import { load } from 'cheerio';

import { type JobPostingJSONLDType, jobPostingJSONLDSchema } from '../schemas/job-posting-json-ld.schema.js';

/**
 * Scripts that carry the structured data of a page
 *
 * @type {string}
 */
const JSON_LD_SCRIPTS = 'script[type="application/ld+json"]';

/**
 * Type of schema.org a vacancy has
 *
 * @type {string}
 */
const JOB_POSTING_TYPE = 'JobPosting';

/**
 * The posting a page describes in its JSON-LD — `JobPosting` of schema.org, alone, in a list or in `@graph`; the first
 * one that matches the schema. `undefined` when the page has none or its JSON is broken
 *
 * @param {string} html
 *
 * @returns {JobPostingJSONLDType | undefined}
 */
export function jobPostingJSONLD(html: string): JobPostingJSONLDType | undefined {
  const $ = load(html);

  return $(JSON_LD_SCRIPTS)
    .toArray()
    .flatMap(script => jsonLDNodes(parseJSON($(script).text())))
    .filter(node => isJobPosting(node))
    .map(node => jobPostingJSONLDSchema.safeParse(node))
    .find(result => result.success)?.data;
}

/**
 * JSON of a script, `undefined` if it is broken
 *
 * @param {string} text
 *
 * @returns {unknown}
 */
function parseJSON(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * The nodes of a JSON-LD value: the value itself, the items of a list and of `@graph`
 *
 * @param {unknown} value
 *
 * @returns {unknown[]}
 */
function jsonLDNodes(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value.flatMap(item => jsonLDNodes(item));
  }

  if (typeof value !== 'object' || value === null) {
    return [];
  }

  const graph = (value as Record<string, unknown>)['@graph'];

  return [value, ...(graph === undefined ? [] : jsonLDNodes(graph))];
}

/**
 * Whether a node is a `JobPosting` — its `@type` is the name or a list holding it
 *
 * @param {unknown} node
 *
 * @returns {boolean}
 */
function isJobPosting(node: unknown): boolean {
  const type = (node as Record<string, unknown>)['@type'];

  return type === JOB_POSTING_TYPE || (Array.isArray(type) && type.includes(JOB_POSTING_TYPE));
}
