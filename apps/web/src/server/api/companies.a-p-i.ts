import { connection } from 'next/server';
import { cache } from 'react';
import 'server-only';

import { type CompanyListType, companyListSchema } from '../schemas/company-list.schema';
import { type CompanyType, companySchema } from '../schemas/company.schema';
import { requestJSON, requestOptional } from './request';

/**
 * The companies of the API — `/api/companies`
 */
export const companiesAPI = {
  /**
   * One page of the companies the query selects; the query carries the names of the API
   *
   * @param {URLSearchParams} query
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<CompanyListType>}
   */
  list: async (query: URLSearchParams): Promise<CompanyListType> => {
    await connection();

    const search = query.toString();

    return requestJSON(search ? `/api/companies?${search}` : '/api/companies', companyListSchema);
  },

  /**
   * One company by its key, read once per request of a page — its title and the page share it; undefined when no
   * vacancy has it
   *
   * @param {string} companyKey
   *
   * @throws {APIClientError} If the API fails or answers in an unknown shape
   *
   * @returns {Promise<CompanyType | undefined>}
   */
  get: cache(async (companyKey: string): Promise<CompanyType | undefined> => {
    await connection();

    return requestOptional(`/api/companies/${encodeURIComponent(companyKey)}`, companySchema);
  })
};
