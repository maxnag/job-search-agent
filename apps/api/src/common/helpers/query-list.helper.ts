import { z } from 'zod';

/**
 * A query value that may come once or repeated — always a list
 *
 * @param {TItem} item
 *
 * @template TItem
 *
 * @returns {z.ZodType}
 */
export function queryList<TItem extends z.ZodType>(item: TItem) {
  return z.preprocess(value => (value === undefined || Array.isArray(value) ? value : [value]), z.array(item).optional());
}
