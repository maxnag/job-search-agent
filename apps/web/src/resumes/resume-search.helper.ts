import { ResumeSortEnum, SortOrderEnum } from '@job-agent/shared';

import { setValues, unlessDefault } from '@/search/query-writer.helper';
import type { SearchParamsType } from '@/search/search-params.type';

import { type ResumeSearchType, resumeSearchSchema } from './resume-search.schema';

/**
 * Read the order of the versions from the query of the address
 *
 * @param {SearchParamsType} query
 *
 * @returns {ResumeSearchType}
 */
export function parseResumeSearch(query: SearchParamsType): ResumeSearchType {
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

  setValues(query, [
    ['sort', unlessDefault(search.sort, ResumeSortEnum.UPLOADED_AT)],
    ['order', unlessDefault(search.order, SortOrderEnum.DESC)]
  ]);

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
