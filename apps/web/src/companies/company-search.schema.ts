import { z } from 'zod';

import { CompanySortEnum, DEFAULT_VACANCY_PAGE_SIZE, SortOrderEnum, VACANCY_PAGE_SIZES } from '@job-agent/shared';

import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';

/**
 * A text of the query: trimmed, an empty one is no filter
 */
const text = z
  .string()
  .trim()
  .transform(value => value || undefined)
  .optional()
  .catch(undefined);

/**
 * Country codes of the query: missing — the default countries; present — its valid codes, so an empty value
 * (`country=`) means any country. Unknown values are dropped
 */
const countries = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform(value =>
    value === undefined
      ? [...DEFAULT_COUNTRIES]
      : [value]
          .flat()
          .map(entry => entry.trim().toUpperCase())
          .filter(entry => /^[A-Z]{2}$/.test(entry))
  )
  .catch([...DEFAULT_COUNTRIES]);

/**
 * Filters, order and page of the list of companies as the address carries them. By default the companies with a
 * fitting vacancy in the default countries; a wrong value falls back to its default
 */
export const companySearchSchema = z
  .object({
    q: text,
    country: countries,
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
    sort: z.enum(CompanySortEnum).default(CompanySortEnum.MATCHED).catch(CompanySortEnum.MATCHED),
    order: z.enum(SortOrderEnum).default(SortOrderEnum.DESC).catch(SortOrderEnum.DESC),
    page: z.coerce.number().int().positive().default(1).catch(1),
    page_size: z.coerce
      .number()
      .int()
      .refine(size => VACANCY_PAGE_SIZES.includes(size))
      .default(DEFAULT_VACANCY_PAGE_SIZE)
      .catch(DEFAULT_VACANCY_PAGE_SIZE)
  })
  .transform(({ page_size, ...search }) => ({ ...search, pageSize: page_size }));

/**
 * Filters, order and page of the list of companies
 */
export type CompanySearchType = z.output<typeof companySearchSchema>;
