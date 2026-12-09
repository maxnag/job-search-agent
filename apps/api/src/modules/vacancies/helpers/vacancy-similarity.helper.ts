import { normalizeCompany, words } from './vacancy-key.helper.js';

/**
 * Whether the words of `needle` stand together, in order, among the words of `haystack`
 *
 * @param {readonly string[]} haystack
 * @param {readonly string[]} needle
 *
 * @returns {boolean}
 */
export function containsWords(haystack: readonly string[], needle: readonly string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) {
    return false;
  }

  for (let start = 0; start + needle.length <= haystack.length; start++) {
    if (needle.every((word, offset) => haystack[start + offset] === word)) {
      return true;
    }
  }

  return false;
}

/**
 * Whether the words of one value stand together in the other, either way round
 *
 * @param {readonly string[]} a
 * @param {readonly string[]} b
 *
 * @returns {boolean}
 */
function eitherContains(a: readonly string[], b: readonly string[]): boolean {
  return containsWords(a, b) || containsWords(b, a);
}

/**
 * Two company names may be one company: the words of one normalized name stand together in the other — `Port` and
 * `Port.io`, never `Port` and `Portainer`
 *
 * @param {string} a
 * @param {string} b
 *
 * @returns {boolean}
 */
export function sameCompany(a: string, b: string): boolean {
  return eitherContains(words(normalizeCompany(a)), words(normalizeCompany(b)));
}

/**
 * Two titles may be one position: the words of one stand together in the other — `Senior Backend Engineer` and
 * `Backend Engineer`
 *
 * @param {string} a
 * @param {string} b
 *
 * @returns {boolean}
 */
export function samePosition(a: string, b: string): boolean {
  return eitherContains(words(a), words(b));
}
