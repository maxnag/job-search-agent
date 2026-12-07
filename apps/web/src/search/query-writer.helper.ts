/**
 * A value a query carries as text; undefined is left out
 */
type QueryValueType = string | number | boolean | undefined;

/**
 * Write a repeated filter into the query of the address: nothing when it holds its defaults, order aside; one empty
 * value when the owner cleared a filter that has defaults — so the list does not fall back to them —; else each value
 *
 * @param {URLSearchParams} query
 * @param {string} key
 * @param {readonly string[]} values
 * @param {readonly string[]} defaults
 *
 * @returns {void}
 */
export function appendList(query: URLSearchParams, key: string, values: readonly string[], defaults: readonly string[]): void {
  const isDefault = values.length === defaults.length && values.every(value => defaults.includes(value));

  if (isDefault) {
    return;
  }

  if (values.length === 0) {
    query.set(key, '');

    return;
  }

  appendAll(query, key, values);
}

/**
 * Write each value of a repeated filter into the query — the query of the API, which knows no defaults of a page
 *
 * @param {URLSearchParams} query
 * @param {string} key
 * @param {readonly string[]} values
 *
 * @returns {void}
 */
export function appendAll(query: URLSearchParams, key: string, values: readonly string[]): void {
  for (const value of values) {
    query.append(key, value);
  }
}

/**
 * Write single values into the query; an undefined one is left out
 *
 * @param {URLSearchParams} query
 * @param {readonly (readonly [string, QueryValueType])[]} entries
 *
 * @returns {void}
 */
export function setValues(query: URLSearchParams, entries: readonly (readonly [string, QueryValueType])[]): void {
  for (const [key, value] of entries) {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  }
}

/**
 * The value written into the address, or undefined when it is the default — a default is left out, so a link stays
 * short
 *
 * @param {TValue} value
 * @param {TValue} fallback
 *
 * @template TValue
 *
 * @returns {TValue | undefined}
 */
export function unlessDefault<TValue>(value: TValue, fallback: TValue): TValue | undefined {
  return value === fallback ? undefined : value;
}
