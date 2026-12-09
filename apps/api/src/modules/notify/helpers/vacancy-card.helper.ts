import { InlineKeyboard } from 'grammy';

import { VacancyActionKindEnum, VacancyMatchVerdictEnum, WorkModeEnum } from '@job-agent/shared';

import { localDay } from '../../applications/helpers/local-day.helper.js';
import type { ISimilarApplicationRow } from '../../applications/interfaces/similar-application.interface.js';
import { MatchRuleEnum } from '../../matching/enums/match-rule.enum.js';
import type { IMatchReason } from '../../matching/interfaces/match-reason.interface.js';
import { VACANCY_FIELD_LIMITS, clipText } from '../../vacancies/helpers/vacancy-fields.helper.js';
import type { ISourceNotice, IVacancyNotice } from '../interfaces/vacancy-notice.interface.js';
import type { IVacancyPrevious } from '../interfaces/vacancy-previous.interface.js';

/**
 * Prefix of the callback data of an action button: `action:<vacancy id>:<kind>`
 *
 * @type {string}
 */
const ACTION_PREFIX = 'action';

/**
 * Callback data of an action button, parsed by the bot
 *
 * @type {RegExp}
 */
export const ACTION_DATA = new RegExp(`^${ACTION_PREFIX}:(\\d+):(${Object.values(VacancyActionKindEnum).join('|')})$`);

/**
 * Header of a card by verdict
 *
 * @type {Readonly<Record<VacancyMatchVerdictEnum, string>>}
 */
const VERDICT_HEADERS: Readonly<Record<VacancyMatchVerdictEnum, string>> = {
  [VacancyMatchVerdictEnum.FIT]: '✅ Fits',
  [VacancyMatchVerdictEnum.ALMOST]: '🟡 Almost',
  [VacancyMatchVerdictEnum.NO_FIT]: '⛔ Does not fit'
};

/**
 * Work mode as a card writes it
 *
 * @type {Readonly<Record<WorkModeEnum, string>>}
 */
const WORK_MODES: Readonly<Record<WorkModeEnum, string>> = {
  [WorkModeEnum.ONSITE]: 'on-site',
  [WorkModeEnum.HYBRID]: 'hybrid',
  [WorkModeEnum.REMOTE]: 'remote'
};

/**
 * Labels of the action buttons
 *
 * @type {Readonly<Record<VacancyActionKindEnum, string>>}
 */
const ACTION_LABELS: Readonly<Record<VacancyActionKindEnum, string>> = {
  [VacancyActionKindEnum.INTERESTED]: 'Interested',
  [VacancyActionKindEnum.SKIPPED]: 'Skip',
  [VacancyActionKindEnum.APPLIED]: 'Applied'
};

/**
 * Text safe inside Telegram HTML
 *
 * @param {string} text
 *
 * @returns {string}
 */
export function escapeHTML(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

/**
 * The title of a vacancy in bold, after its id — the id is what the web search, the card page and MCP take; the title
 * is clipped before escaping, the id never
 *
 * @param {IVacancyNotice} vacancy
 *
 * @returns {string}
 */
export function vacancyTitleHTML(vacancy: IVacancyNotice): string {
  return `<b>${vacancy.vacancyId} ${escapeHTML(clipText(vacancy.title, VACANCY_FIELD_LIMITS.title))}</b>`;
}

/**
 * Title, company, place and the link — the part every message about a vacancy has; title and company clipped before
 * escaping, so a card stays within the Telegram limit and no entity is cut in half
 *
 * @param {IVacancyNotice} vacancy
 *
 * @returns {string[]}
 */
function vacancyLines(vacancy: IVacancyNotice): string[] {
  const place = [vacancy.city, vacancy.country].filter(Boolean).join(', ');
  const where = [place, vacancy.workMode ? WORK_MODES[vacancy.workMode] : ''].filter(Boolean).join(' · ');

  const company = clipText(vacancy.company, VACANCY_FIELD_LIMITS.company);

  return [vacancyTitleHTML(vacancy), escapeHTML(company), ...(where ? [`📍 ${escapeHTML(where)}`] : [])];
}

/**
 * The line a finding adds to a card, or undefined for one a card does not show
 *
 * @param {IMatchReason} reason
 *
 * @returns {string | undefined}
 */
function reasonLine(reason: IMatchReason): string | undefined {
  const params = reason.params ?? {};

  if (reason.rule === MatchRuleEnum.LANGUAGES && Array.isArray(params.matched)) {
    return `💻 ${escapeHTML(params.matched.map(String).join(', '))}`;
  }

  if (reason.rule === MatchRuleEnum.LANGUAGES && reason.effect === VacancyMatchVerdictEnum.ALMOST) {
    return '⚠ no programming language named';
  }

  if (reason.rule === MatchRuleEnum.EXPERIENCE) {
    return `⚠ requires ${String(params.required)}+ years`;
  }

  if (reason.rule === MatchRuleEnum.HEBREW && reason.effect === VacancyMatchVerdictEnum.FIT) {
    return '🇮🇱 Hebrew is a plus';
  }

  return undefined;
}

/**
 * The link to the vacancy page, and to the posting on the company board it was read from when it has one
 *
 * @param {IVacancyNotice} vacancy
 *
 * @returns {string}
 */
function link(vacancy: IVacancyNotice): string {
  const open = `<a href="${escapeHTML(vacancy.url)}">Open the vacancy</a>`;

  return vacancy.textURL ? `${open} · <a href="${escapeHTML(vacancy.textURL)}">On the company board</a>` : open;
}

/**
 * A line per application to another vacancy that may be the same position: its id links to the page of that position,
 * which opens on a phone too — the API does not know the address of the web
 *
 * @param {readonly ISimilarApplicationRow[]} similar
 *
 * @returns {string[]}
 */
export function similarApplicationLines(similar: readonly ISimilarApplicationRow[]): string[] {
  return similar.map(
    application =>
      `⚠️ Already applied to a similar one: <a href="${escapeHTML(application.url)}">#${application.vacancyId}</a> · ` +
      `${escapeHTML(clipText(application.company, VACANCY_FIELD_LIMITS.company))} · ${localDay(application.appliedAt)} · ${application.status}`
  );
}

/**
 * Card of a `fit` or `almost` verdict: title, company, place, matched languages and the marks — never the owner's
 * own years —, then the applications that may be the same position
 *
 * @param {IVacancyNotice} vacancy
 * @param {readonly ISimilarApplicationRow[]} [similar]
 *
 * @returns {string}
 */
export function formatMatchCard(vacancy: IVacancyNotice, similar: readonly ISimilarApplicationRow[] = []): string {
  const header = vacancy.verdict ? VERDICT_HEADERS[vacancy.verdict] : '';
  const marks = vacancy.reasons.map(reasonLine).filter(line => line !== undefined);

  return [header, ...vacancyLines(vacancy), ...marks, ...similarApplicationLines(similar), link(vacancy)].filter(Boolean).join('\n');
}

/**
 * Header of the card of a vacancy with no description
 *
 * @type {string}
 */
const UNREAD_HEADER = '🔍 No description — check it yourself';

/**
 * Card of a vacancy whose page is never read: title, company and place as its listing said, the applications that
 * may be the same position, the link — no verdict, there is nothing to match against the resume
 *
 * @param {IVacancyNotice} vacancy
 * @param {readonly ISimilarApplicationRow[]} [similar]
 *
 * @returns {string}
 */
export function formatUnreadCard(vacancy: IVacancyNotice, similar: readonly ISimilarApplicationRow[] = []): string {
  return [UNREAD_HEADER, ...vacancyLines(vacancy), ...similarApplicationLines(similar), link(vacancy)].join('\n');
}

/**
 * Message about a vacancy gone from its page or closed by its company, with what the owner already did about it —
 * the message has no buttons, so the choice and the application are written out
 *
 * @param {IVacancyNotice} vacancy
 * @param {IVacancyPrevious} previous
 *
 * @returns {string}
 */
export function formatClosedNotice(vacancy: IVacancyNotice, previous: IVacancyPrevious): string {
  const choice = previous.choice ? [`Your choice: ${ACTION_LABELS[previous.choice]}`] : [];
  const application = previous.application
    ? [`📨 Applied ${localDay(previous.application.appliedAt)} · ${previous.application.status}`]
    : [];

  return ['❌ Closed', ...vacancyLines(vacancy), ...choice, ...application, link(vacancy)].join('\n');
}

/**
 * Message about a vacancy whose page changed, with its verdict now
 *
 * @param {IVacancyNotice} vacancy
 *
 * @returns {string}
 */
export function formatChangedNotice(vacancy: IVacancyNotice): string {
  const verdict = vacancy.verdict ? `Now: ${VERDICT_HEADERS[vacancy.verdict]}` : '';
  const marks = vacancy.reasons.map(reasonLine).filter(line => line !== undefined);

  return ['✏️ Changed', ...vacancyLines(vacancy), verdict, ...marks, link(vacancy)].filter(Boolean).join('\n');
}

/**
 * Message about a source the crawler stopped, with what to do
 *
 * @param {ISourceNotice} source
 *
 * @returns {string}
 */
export function formatSourceBlockedNotice(source: ISourceNotice): string {
  return [
    `⛔ Source stopped: <b>${escapeHTML(source.name)}</b>`,
    `Status: ${escapeHTML(source.status)}`,
    ...(source.error ? [escapeHTML(source.error)] : []),
    escapeHTML(source.url),
    'Scans resume after source_status is set back to ok.'
  ].join('\n');
}

/**
 * Message about the mailbox the job mail reading cannot open, with what to do; the reading stays off until the API
 * starts again
 *
 * @returns {string}
 */
export function formatJobMailDisabledNotice(): string {
  return [
    '📭 Job mail is off',
    'The mailbox refused the account or its app password.',
    'Check JOB_MAIL_IMAP_USER and JOB_MAIL_IMAP_PASSWORD in .env, then restart the API.'
  ].join('\n');
}

/**
 * Buttons under a card; the pressed one is ticked, the others stay so the choice can change
 *
 * @param {number} vacancyId
 * @param {VacancyActionKindEnum} [chosen]
 *
 * @returns {InlineKeyboard}
 */
export function actionKeyboard(vacancyId: number, chosen?: VacancyActionKindEnum): InlineKeyboard {
  const keyboard = new InlineKeyboard();

  for (const kind of Object.values(VacancyActionKindEnum)) {
    keyboard.text(`${kind === chosen ? '✓ ' : ''}${ACTION_LABELS[kind]}`, `${ACTION_PREFIX}:${vacancyId}:${kind}`);
  }

  return keyboard;
}
