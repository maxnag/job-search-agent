import type { SearchParamsType } from './search-params.type';

/**
 * A query as a page receives it: a key named twice gives the list of its values
 *
 * @param {string | URLSearchParams} query Without `?`
 *
 * @returns {SearchParamsType}
 */
export function queryRecord(query: string | URLSearchParams): SearchParamsType {
  const params = typeof query === 'string' ? new URLSearchParams(query) : query;
  const record: SearchParamsType = {};

  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);

    record[key] = values.length > 1 ? values : values[0];
  }

  return record;
}
