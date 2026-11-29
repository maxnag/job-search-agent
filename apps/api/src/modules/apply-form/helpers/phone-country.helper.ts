/**
 * Country by the international code a phone number starts with — the countries of the search
 *
 * @type {ReadonlyMap<string, string>}
 */
const PHONE_COUNTRIES: ReadonlyMap<string, string> = new Map([
  ['972', 'Israel'],
  ['380', 'Ukraine']
]);

/**
 * Prefixes an international number starts with
 *
 * @type {readonly string[]}
 */
const INTERNATIONAL_PREFIXES: readonly string[] = ['+', '00'];

/**
 * The country of a phone number, in English, by its international code; null — a local number or a code of a country
 * not searched
 *
 * @param {string | null} phone
 *
 * @returns {string | null}
 */
export function phoneCountry(phone: string | null): string | null {
  const trimmed = (phone ?? '').trim();
  const prefix = INTERNATIONAL_PREFIXES.find(known => trimmed.startsWith(known));

  if (prefix === undefined) {
    return null;
  }

  const digits = trimmed.slice(prefix.length).replaceAll(/\D/g, '');
  const code = [...PHONE_COUNTRIES.keys()].find(known => digits.startsWith(known));

  return code ? (PHONE_COUNTRIES.get(code) ?? null) : null;
}
