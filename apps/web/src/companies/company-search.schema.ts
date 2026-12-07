import { z } from 'zod';

import { CompanySortEnum } from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';
import { countryCode, enumOr, listOf, pageNumber, pageSize, searchText, sortOrder } from '@/search/search-fields.schema';

/**
 * Filters, order and page of the list of companies as the address carries them. By default the companies with a
 * fitting vacancy in the default countries; a wrong value falls back to its default
 */
export const companySearchSchema = z
  .object({
    q: searchText(),
    country: listOf(countryCode(), DEFAULT_COUNTRIES),
    matched: z
      .string()
      .optional()
      .transform(value => value !== 'false')
      .catch(true),
    closed: z
      .literal('true')
      .transform(() => true)
      .optional()
      .catch(undefined),
    sort: enumOr(CompanySortEnum, CompanySortEnum.MATCHED),
    order: sortOrder(),
    page: pageNumber(),
    page_size: pageSize()
  })
  .transform(({ page_size, ...search }) => ({ ...search, pageSize: page_size }));

/**
 * Filters, order and page of the list of companies
 */
export type CompanySearchType = z.output<typeof companySearchSchema>;
