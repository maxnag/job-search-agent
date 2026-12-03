import { ResumeSortEnum, SortOrderEnum } from '@job-agent/shared';

import { type ResumeSearchType, resumeSearchSchema } from './resume-search.schema';

/**
 * Read the order of the versions from the query of the address
 *
 * @param {Record<string, string | string[] | undefined>} query
 *
 * @returns {ResumeSearchType}
 */
export function parseResumeSearch(query: Record<string, string | string[] | undefined>): ResumeSearchType {
  return resumeSearchSchema.parse(query);
}

/**
 * Write the order as a query of the address; the defaults are left out
 *
 * @param {ResumeSearchType} search
 *
 * @returns {URLSearchParams}
 */
export function toResumeQuery(search: ResumeSearchType): URLSearchParams {
  const query = new URLSearchParams();

  if (search.sort !== ResumeSortEnum.UPLOADED_AT) {
    query.set('sort', search.sort);
  }

  if (search.order !== SortOrderEnum.DESC) {
    query.set('order', search.order);
  }

  return query;
}

/**
 * The query of `GET /api/resumes` for the order
 *
 * @param {ResumeSearchType} search
 *
 * @returns {URLSearchParams}
 */
export function toResumeAPIQuery(search: ResumeSearchType): URLSearchParams {
  return new URLSearchParams({ sort: search.sort, order: search.order });
}
