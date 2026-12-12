import { z } from 'zod';

import { DEFAULT_LIST_PAGE_SIZE, LIST_PAGE_SIZES, NO_COUNTRY, SortOrderEnum } from '@job-agent/shared';

/**
 * A text filter: trimmed, an empty or a wrong one is none
 *
 * @returns {z.ZodType<string | undefined>}
 */
export function searchText() {
  return z
    .string()
    .trim()
    .transform(value => value || undefined)
    .optional()
    .catch(undefined);
}

/**
 * A repeated filter: the defaults when the query does not name it, else every value the item schema accepts — so a
 * key named once with an empty value is an empty list, not the defaults
 *
 * @param {z.ZodType<TItem>} item
 * @param {readonly TItem[]} defaults
 *
 * @template TItem
 *
 * @returns {z.ZodType<TItem[]>}
 */
export function listOf<TItem>(item: z.ZodType<TItem>, defaults: readonly TItem[]) {
  return z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform(value =>
      value === undefined
        ? [...defaults]
        : [value].flat().flatMap(entry => {
            const parsed = item.safeParse(entry);

            return parsed.success ? [parsed.data] : [];
          })
    )
    .catch([...defaults]);
}

/**
 * A country of the query: two letters, upper case, or `NO_COUNTRY` for the vacancies with no country
 *
 * @returns {z.ZodType<string>}
 */
export function countryCode() {
  return z
    .string()
    .transform(value => value.trim())
    .transform(value => (value === NO_COUNTRY ? value : value.toUpperCase()))
    .pipe(z.union([z.literal(NO_COUNTRY), z.string().regex(/^[A-Z]{2}$/)]));
}

/**
 * A value of an enum, its default when the query names none or a wrong one — the column a list is sorted by
 *
 * @param {TValues} values
 * @param {TValues[keyof TValues]} fallback
 *
 * @template TValues
 *
 * @returns {z.ZodType<TValues[keyof TValues]>}
 */
export function enumOr<TValues extends Readonly<Record<string, string>>>(values: TValues, fallback: TValues[keyof TValues]) {
  return z.enum(values).default(fallback).catch(fallback);
}

/**
 * The direction of the order, the latest first unless given
 *
 * @param {SortOrderEnum} [fallback]
 *
 * @returns {z.ZodType<SortOrderEnum>}
 */
export function sortOrder(fallback: SortOrderEnum = SortOrderEnum.DESC) {
  return enumOr(SortOrderEnum, fallback);
}

/**
 * The number of the page, the first unless given
 *
 * @returns {z.ZodType<number>}
 */
export function pageNumber() {
  return z.coerce.number().int().positive().default(1).catch(1);
}

/**
 * The size of the page, one of the sizes a list offers
 *
 * @returns {z.ZodType<number>}
 */
export function pageSize() {
  return z.coerce
    .number()
    .int()
    .refine(size => LIST_PAGE_SIZES.includes(size))
    .default(DEFAULT_LIST_PAGE_SIZE)
    .catch(DEFAULT_LIST_PAGE_SIZE);
}
