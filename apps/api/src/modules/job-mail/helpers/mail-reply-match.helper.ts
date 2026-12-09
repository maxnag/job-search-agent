import { ATSKindEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { ATS_ADDRESSES, parseATSBoard } from '../../ats/helpers/a-t-s-board.helper.js';
import { normalizeCompany, words } from '../../vacancies/helpers/vacancy-key.helper.js';
import { containsWords, sameCompany, samePosition } from '../../vacancies/helpers/vacancy-similarity.helper.js';
import type { IMailReplyCandidate, IMailReplyClues, IMailReplyMatch } from '../interfaces/mail-reply-match.interface.js';

/**
 * Sender domain of the notifications of a Comeet company: `<company slug>.comeet-notifications.com`
 *
 * @type {string}
 */
const COMEET_NOTIFICATIONS_SUFFIX = '.comeet-notifications.com';

/**
 * Scheme of the source of a job alert sender: `mailto:@<domain>`
 *
 * @type {string}
 */
const JOB_MAIL_SOURCE_PREFIX = 'mailto:@';

/**
 * Second-level labels under a country domain that a company registers below: `co.il`, `com.ua`
 *
 * @type {ReadonlySet<string>}
 */
const COUNTRY_SECOND_LEVELS: ReadonlySet<string> = new Set(['co', 'com', 'org', 'net', 'ac', 'gov']);

/**
 * Length of a country top-level domain
 *
 * @type {number}
 */
const COUNTRY_TLD_LENGTH = 2;

/**
 * Domains many companies send from or post on — job boards, applicant tracking systems, mail services. Such a domain
 * names no company, so it never ties a reply to an application
 *
 * @type {ReadonlySet<string>}
 */
const SHARED_DOMAINS: ReadonlySet<string> = new Set([
  ...ATS_ADDRESSES.flatMap(addresses => [...addresses.hosts.keys()].map(host => registrableDomain(host))),
  'comeet-notifications.com',
  'greenhouse-mail.io',
  'linkedin.com',
  'glassdoor.com',
  'indeed.com',
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'yahoo.com'
]);

/**
 * Whether a domain names no company: a job board, a tracking system or a mail service many companies send from
 *
 * @param {string} domain
 *
 * @returns {boolean}
 */
export function isSharedDomain(domain: string): boolean {
  return !domain || SHARED_DOMAINS.has(registrableDomain(domain));
}

/**
 * The domain a company registered: `joinus.guesty.com` → `guesty.com`, `jobs.example.co.il` → `example.co.il`
 *
 * @param {string} host
 *
 * @returns {string}
 */
export function registrableDomain(host: string): string {
  const labels = host.toLowerCase().replace(/\.$/, '').split('.');
  const tld = labels.at(-1) ?? '';
  const second = labels.at(-2) ?? '';
  const size = tld.length === COUNTRY_TLD_LENGTH && COUNTRY_SECOND_LEVELS.has(second) ? 3 : 2;

  return labels.slice(-size).join('.');
}

/**
 * Letters and digits only, lower case — `clover.security` and `clover_security` are the same slug
 *
 * @param {string} value
 *
 * @returns {string}
 */
function compact(value: string): string {
  return words(value).join('');
}

/**
 * The company named by the e-mail or its sender is the company of the vacancy
 *
 * @param {IMailReplyCandidate} candidate
 * @param {IMailReplyClues} clues
 *
 * @returns {boolean}
 */
function companyMatches(candidate: IMailReplyCandidate, clues: IMailReplyClues): boolean {
  if (clues.learnedCompanyKey !== null && clues.learnedCompanyKey === candidate.companyKey) {
    return true;
  }

  const sender = clues.senderName ? words(clues.senderName) : [];

  return (
    (clues.company !== null && sameCompany(candidate.company, clues.company)) ||
    containsWords(sender, words(normalizeCompany(candidate.company)))
  );
}

/**
 * The Comeet board of the vacancy or of its source, as a compact slug
 *
 * @param {IMailReplyCandidate} candidate
 *
 * @returns {string | undefined}
 */
function comeetSlug(candidate: IMailReplyCandidate): string | undefined {
  const board = [candidate.sourceURL, candidate.vacancyURL]
    .map(url => parseATSBoard(url))
    .find(parsed => parsed?.kind === ATSKindEnum.COMEET);
  const slug = board?.board.split('/')[0];

  return slug ? compact(slug) : undefined;
}

/**
 * The sender is the Comeet notifications of the company of the vacancy
 *
 * @param {IMailReplyCandidate} candidate
 * @param {string} senderDomain
 *
 * @returns {boolean}
 */
function comeetMatches(candidate: IMailReplyCandidate, senderDomain: string): boolean {
  if (!senderDomain.endsWith(COMEET_NOTIFICATIONS_SUFFIX)) {
    return false;
  }

  const slug = comeetSlug(candidate);

  return slug !== undefined && slug === compact(senderDomain.slice(0, -COMEET_NOTIFICATIONS_SUFFIX.length));
}

/**
 * The sender writes from the domain of the vacancy or of the company career page; a shared domain, or the domain of the
 * job alert sender a vacancy came from — a board, whatever its name —, ties nothing
 *
 * @param {IMailReplyCandidate} candidate
 * @param {string} senderDomain
 *
 * @returns {boolean}
 */
function domainMatches(candidate: IMailReplyCandidate, senderDomain: string): boolean {
  const sender = senderDomain ? registrableDomain(senderDomain) : '';

  if (isSharedDomain(sender)) {
    return false;
  }

  if (candidate.sourceFetchMode === SourceFetchModeEnum.JOB_MAIL) {
    return (
      registrableDomain(candidate.sourceURL.replace(JOB_MAIL_SOURCE_PREFIX, '')) !== sender && hostMatches(candidate.vacancyURL, sender)
    );
  }

  return hostMatches(candidate.vacancyURL, sender) || hostMatches(candidate.sourceURL, sender);
}

/**
 * The sender writes for the company of the vacancy: from the domain of the vacancy or of its career page, or as the
 * Comeet notifications of its board — never from a shared domain or the domain of the job alert sender it came from
 *
 * @param {IMailReplyCandidate} candidate
 * @param {string} senderDomain
 *
 * @returns {boolean}
 */
export function isCompanySender(candidate: IMailReplyCandidate, senderDomain: string): boolean {
  return comeetMatches(candidate, senderDomain) || domainMatches(candidate, senderDomain);
}

/**
 * The address is on the given registered domain
 *
 * @param {string} url
 * @param {string} domain
 *
 * @returns {boolean}
 */
function hostMatches(url: string, domain: string): boolean {
  const host = URL.parse(url)?.hostname;

  return host !== undefined && host !== '' && registrableDomain(host) === domain;
}

/**
 * The title of the vacancy is the position the e-mail names, or one holds the other
 *
 * @param {IMailReplyCandidate} candidate
 * @param {string} position
 *
 * @returns {boolean}
 */
function positionMatches(candidate: IMailReplyCandidate, position: string): boolean {
  return samePosition(candidate.title, position);
}

/**
 * The applications opened within the window of the e-mail — before it or after it
 *
 * @param {readonly IMailReplyCandidate[]} candidates
 * @param {IMailReplyClues} clues
 *
 * @returns {IMailReplyCandidate[]}
 */
function recent(candidates: readonly IMailReplyCandidate[], clues: IMailReplyClues): IMailReplyCandidate[] {
  return candidates.filter(candidate => Math.abs(clues.receivedAt.getTime() - candidate.appliedAt.getTime()) <= clues.windowMs);
}

/**
 * The application a reply is about. An application fits by the company the e-mail or its sender names, by the company
 * the owner tied a reply from this sender domain to before, by the Comeet notifications of its board, or by the domain
 * of the company — never by the domain of a job board or a tracking system. Several fitting ones are told apart by the
 * position, then by the applications opened within the window of the e-mail; when that leaves not exactly one, none is
 * chosen
 *
 * @param {IMailReplyClues} clues
 * @param {readonly IMailReplyCandidate[]} candidates Applications opened before the e-mail came
 *
 * @returns {IMailReplyMatch}
 */
export function matchMailReply(clues: IMailReplyClues, candidates: readonly IMailReplyCandidate[]): IMailReplyMatch {
  const fitting = candidates.filter(candidate => companyMatches(candidate, clues) || isCompanySender(candidate, clues.senderDomain));

  if (fitting.length <= 1) {
    return { application: fitting[0] ?? null, fitting };
  }

  const position = clues.position;
  const byPosition = position ? fitting.filter(candidate => positionMatches(candidate, position)) : [];
  const named = byPosition.length > 0 ? byPosition : fitting;
  const narrowed = named.length > 1 ? recent(named, clues) : named;

  return { application: narrowed.length === 1 ? (narrowed[0] ?? null) : null, fitting };
}
