import type { JobPostingJSONLDType } from '../../extraction/schemas/job-posting-json-ld.schema.js';
import { VACANCY_FIELD_LIMITS, clipText } from '../../vacancies/helpers/vacancy-fields.helper.js';
import type { IListedPosition } from '../interfaces/listed-position.interface.js';

/**
 * Letters of the alphabet, to list every two-letter code
 *
 * @type {readonly string[]}
 */
const LETTERS: readonly string[] = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

/**
 * Codes ISO 3166-1 leaves to private use — `Intl` names them (`ZZ` is "Unknown Region"), no posting means them
 *
 * @type {RegExp}
 */
const PRIVATE_USE_CODE = /^(AA|Q[M-Z]|X[A-Z]|ZZ)$/;

/**
 * ISO 3166-1 alpha-2 codes by the English name of the country, lower case
 *
 * @type {ReadonlyMap<string, string>}
 */
const COUNTRY_CODES: ReadonlyMap<string, string> = countryCodes();

/**
 * Every ISO 3166-1 alpha-2 code `Intl` names
 *
 * @type {ReadonlySet<string>}
 */
const REGION_CODES: ReadonlySet<string> = new Set(COUNTRY_CODES.values());

/**
 * The position a vacancy page describes in its JSON-LD: the title, the company and the first place, by code; the work
 * mode is left to the extraction — boards mark a hybrid position `TELECOMMUTE` as well. `undefined` without a company:
 * a position without one has no dedup key
 *
 * @param {string} url Link of the vacancy
 * @param {JobPostingJSONLDType} posting
 *
 * @returns {IListedPosition | undefined}
 */
export function jobPostingPosition(url: string, posting: JobPostingJSONLDType): IListedPosition | undefined {
  const company = posting.hiringOrganization?.name.trim();

  if (!company) {
    return undefined;
  }

  const location = Array.isArray(posting.jobLocation) ? posting.jobLocation[0] : posting.jobLocation;
  const address = typeof location?.address === 'object' ? location.address : undefined;
  const country = typeof address?.addressCountry === 'object' ? address.addressCountry.name : address?.addressCountry;
  const localities = address?.addressLocality;
  const city = (Array.isArray(localities) ? localities[0] : localities)?.trim();

  return {
    url,
    title: clipText(posting.title, VACANCY_FIELD_LIMITS.title),
    company: clipText(company, VACANCY_FIELD_LIMITS.company),
    country: countryCode(country),
    city: city ? clipText(city, VACANCY_FIELD_LIMITS.city) : null,
    workMode: null,
    roleFamily: null,
    level: null
  };
}

/**
 * The ISO 3166-1 alpha-2 code of a country a posting names by its code or its English name; null for anything else
 *
 * @param {string | undefined} country
 *
 * @returns {string | null}
 */
function countryCode(country: string | undefined): string | null {
  const text = country?.trim() ?? '';

  return REGION_CODES.has(text.toUpperCase()) ? text.toUpperCase() : (COUNTRY_CODES.get(text.toLowerCase()) ?? null);
}

/**
 * Every two-letter code `Intl` names, by its English name; codes of private use left out
 *
 * @returns {Map<string, string>}
 */
function countryCodes(): Map<string, string> {
  const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  const codes = new Map<string, string>();

  for (const first of LETTERS) {
    for (const second of LETTERS) {
      const code = `${first}${second}`;
      const name = PRIVATE_USE_CODE.test(code) ? undefined : names.of(code);

      if (name) {
        codes.set(name.toLowerCase(), code);
      }
    }
  }

  return codes;
}
