import { setValues } from './query-writer.helper';

/**
 * The query a record of a list opens with, so its card leads back to the list as it was: the query of the list in
 * `from`, and the values the card needs besides; empty when there is nothing to carry
 *
 * @param {string} from The query of the list, without `?`
 * @param {Readonly<Record<string, string | undefined>>} [extra]
 *
 * @returns {string} With `?`, or empty
 */
export function backQuery(from: string, extra: Readonly<Record<string, string | undefined>> = {}): string {
  const query = new URLSearchParams();

  setValues(query, [['from', from || undefined], ...Object.entries(extra)]);

  const text = query.toString();

  return text ? `?${text}` : '';
}
