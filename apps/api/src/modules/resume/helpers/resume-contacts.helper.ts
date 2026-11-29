import type { IResumeContacts } from '@job-agent/shared';

import { resumeContactsSchema } from '../schemas/resume-contacts.schema.js';

/**
 * Characters of the part of an e-mail address before `@`
 *
 * @type {RegExp}
 */
const EMAIL_LOCAL = /^[\w.%+-]+$/;

/**
 * Characters of the domain of an e-mail address
 *
 * @type {RegExp}
 */
const EMAIL_DOMAIN = /^[a-z\d.-]+$/i;

/**
 * Characters that wrap an address in the text and are not part of it
 *
 * @type {string}
 */
const WRAPPING = '<>()[]{},;:"\'.!?';

/**
 * A run of digits, spaces, dots, dashes and brackets that may be a phone number, with or without a leading `+`
 *
 * @type {RegExp}
 */
const PHONE_CANDIDATE = /\+?\d[\d\s().-]{6,}\d/g;

/**
 * Digits a phone number has at least and at most (E.164)
 *
 * @type {{ min: number, max: number }}
 */
const PHONE_DIGITS = { min: 9, max: 15 } as const;

/**
 * A LinkedIn profile
 *
 * @type {RegExp}
 */
const LINKEDIN = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[\w%-]+\/?/i;

/**
 * A GitHub profile
 *
 * @type {RegExp}
 */
const GITHUB = /(?:https?:\/\/)?(?:www\.)?github\.com\/[a-z\d-]+\/?/i;

/**
 * A link written with its scheme
 *
 * @type {RegExp}
 */
const LINK = /https?:\/\/[^\s<>()[\]"']+/gi;

/**
 * Punctuation that ends a sentence after a link, not the link itself
 *
 * @type {string}
 */
const TRAILING_PUNCTUATION = '.,;:!?';

/**
 * A link with the `https://` scheme, without the punctuation after it
 *
 * @param {string} link
 *
 * @returns {string}
 */
function withScheme(link: string): string {
  let end = link.length;

  while (end > 0 && TRAILING_PUNCTUATION.includes(link.charAt(end - 1))) {
    end -= 1;
  }

  const bare = link.slice(0, end);

  return /^https?:\/\//i.test(bare) ? bare : `https://${bare}`;
}

/**
 * A word of the text without the characters that wrap it
 *
 * @param {string} word
 *
 * @returns {string}
 */
function unwrap(word: string): string {
  let start = 0;
  let end = word.length;

  while (start < end && WRAPPING.includes(word.charAt(start))) {
    start += 1;
  }

  while (end > start && WRAPPING.includes(word.charAt(end - 1))) {
    end -= 1;
  }

  return word.slice(start, end);
}

/**
 * The first word of the text that is an e-mail address: one `@`, a local part, a domain with a dot inside
 *
 * @param {string} text
 *
 * @returns {string | null}
 */
function findEmail(text: string): string | null {
  for (const word of text.split(/\s+/)) {
    const candidate = unwrap(word);
    const [local, domain, ...rest] = candidate.split('@');

    if (
      rest.length === 0 &&
      local &&
      domain &&
      EMAIL_LOCAL.test(local) &&
      EMAIL_DOMAIN.test(domain) &&
      domain.includes('.') &&
      !domain.startsWith('.') &&
      !domain.endsWith('.')
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * The first run that has as many digits as a phone number; one with a leading `+` wins
 *
 * @param {string} text
 *
 * @returns {string | null}
 */
function findPhone(text: string): string | null {
  const phones = [...text.matchAll(PHONE_CANDIDATE)]
    .map(match => match[0].replaceAll(/\s+/g, ' ').trim())
    .filter(candidate => {
      const digits = candidate.replaceAll(/\D/g, '').length;

      return digits >= PHONE_DIGITS.min && digits <= PHONE_DIGITS.max;
    });

  return phones.find(phone => phone.startsWith('+')) ?? phones[0] ?? null;
}

/**
 * The contacts code finds in the text of a resume: an e-mail, a phone, LinkedIn and GitHub profiles and the other links
 * written with their scheme. No request is made; the name and the city are the LLM's
 *
 * @param {string} text
 *
 * @returns {Omit<IResumeContacts, 'name' | 'city'>}
 */
export function findResumeContacts(text: string): Omit<IResumeContacts, 'name' | 'city'> {
  const linkedin = LINKEDIN.exec(text)?.[0];
  const github = GITHUB.exec(text)?.[0];
  const links = [...new Set([...text.matchAll(LINK)].map(match => withScheme(match[0])))].filter(
    link => !LINKEDIN.test(link) && !GITHUB.test(link)
  );

  return {
    email: findEmail(text),
    phone: findPhone(text),
    linkedin: linkedin ? withScheme(linkedin) : null,
    github: github ? withScheme(github) : null,
    links
  };
}

/**
 * The contacts a resume version stored with its extraction; none for a version read before contacts were kept
 *
 * @param {Record<string, unknown>} data
 *
 * @returns {IResumeContacts | null}
 */
export function readResumeContacts(data: Record<string, unknown>): IResumeContacts | null {
  return resumeContactsSchema.safeParse(data.contacts).data ?? null;
}
