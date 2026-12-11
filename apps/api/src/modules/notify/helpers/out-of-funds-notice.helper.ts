import { InlineKeyboard } from 'grammy';

import { type IOutOfFundsEntry, OutOfFundsProviderEnum, OutOfFundsReasonEnum } from '@job-agent/shared';

import { localDay } from '../../applications/helpers/local-day.helper.js';
import { OUT_OF_FUNDS_PROVIDER_NAMES } from '../../billing/constants/out-of-funds.constants.js';
import { escapeHTML } from './vacancy-card.helper.js';

/**
 * Prefix of the callback data of the button under a notice: `funds:<provider>`
 *
 * @type {string}
 */
const FUNDS_PREFIX = 'funds';

/**
 * Callback data of the button under a notice, parsed by the bot
 *
 * @type {RegExp}
 */
export const FUNDS_DATA = new RegExp(`^${FUNDS_PREFIX}:(${Object.values(OutOfFundsProviderEnum).join('|')})$`);

/**
 * What waits while each API is out of funds
 *
 * @type {Readonly<Record<OutOfFundsProviderEnum, string>>}
 */
const PAUSED_WORK: Readonly<Record<OutOfFundsProviderEnum, string>> = {
  [OutOfFundsProviderEnum.ANTHROPIC]: 'Paused: scans, job mail, extraction — jobs wait, nothing is lost.',
  [OutOfFundsProviderEnum.BRAVE]: 'Paused: discovery of company boards. Scans go on.'
};

/**
 * Each reason in words
 *
 * @type {Readonly<Record<OutOfFundsReasonEnum, string>>}
 */
const REASON_TEXTS: Readonly<Record<OutOfFundsReasonEnum, string>> = {
  [OutOfFundsReasonEnum.CREDIT]: 'prepaid credits are spent',
  [OutOfFundsReasonEnum.PAYMENT]: 'payment problem',
  [OutOfFundsReasonEnum.TIER_SPEND_CAP]: 'monthly spend cap of the usage tier',
  [OutOfFundsReasonEnum.SPEND_LIMIT]: 'your spend limit is reached',
  [OutOfFundsReasonEnum.QUOTA]: 'monthly quota of the plan is used up'
};

/**
 * Console page of each API where the money is topped up
 *
 * @type {Readonly<Record<OutOfFundsProviderEnum, string>>}
 */
const BILLING_PAGES: Readonly<Record<OutOfFundsProviderEnum, string>> = {
  [OutOfFundsProviderEnum.ANTHROPIC]: 'https://platform.claude.com/spending/billing',
  [OutOfFundsProviderEnum.BRAVE]: 'https://api-dashboard.search.brave.com/app/credits'
};

/**
 * Console pages of the limits, where they differ from the billing page
 *
 * @type {ReadonlyMap<string, string>}
 */
const LIMIT_PAGES: ReadonlyMap<string, string> = new Map([
  [`${OutOfFundsProviderEnum.ANTHROPIC}:${OutOfFundsReasonEnum.TIER_SPEND_CAP}`, 'https://platform.claude.com/spending/rate-limits'],
  [`${OutOfFundsProviderEnum.ANTHROPIC}:${OutOfFundsReasonEnum.SPEND_LIMIT}`, 'https://platform.claude.com/spending/spend-limits'],
  [
    `${OutOfFundsProviderEnum.BRAVE}:${OutOfFundsReasonEnum.SPEND_LIMIT}`,
    'https://api-dashboard.search.brave.com/app/subscriptions/usage-limits'
  ],
  [`${OutOfFundsProviderEnum.BRAVE}:${OutOfFundsReasonEnum.QUOTA}`, 'https://api-dashboard.search.brave.com/app/subscriptions']
]);

/**
 * Day and minute in the local time zone: `2026-12-11 14:32`
 *
 * @param {Date} moment
 *
 * @returns {string}
 */
function localMinute(moment: Date): string {
  const hours = String(moment.getHours()).padStart(2, '0');
  const minutes = String(moment.getMinutes()).padStart(2, '0');

  return `${localDay(moment)} ${hours}:${minutes}`;
}

/**
 * Notice of a paid API out of funds: why, since when, what waits and where to top it up
 *
 * @param {IOutOfFundsEntry} entry
 *
 * @returns {string}
 */
export function formatOutOfFundsNotice(entry: IOutOfFundsEntry): string {
  const page = LIMIT_PAGES.get(`${entry.provider}:${entry.reason}`) ?? BILLING_PAGES[entry.provider];

  return [
    `💸 <b>${OUT_OF_FUNDS_PROVIDER_NAMES[entry.provider]}: out of funds</b>`,
    `Reason: ${REASON_TEXTS[entry.reason]}`,
    `Since: ${localMinute(new Date(entry.since))}`,
    '',
    PAUSED_WORK[entry.provider],
    `Top up: <a href="${escapeHTML(page)}">${escapeHTML(page)}</a>`
  ].join('\n');
}

/**
 * Button under a notice: resume after topping up; once pressed it shows when the work resumed
 *
 * @param {OutOfFundsProviderEnum} provider
 * @param {Date} [resumedAt]
 *
 * @returns {InlineKeyboard}
 */
export function outOfFundsKeyboard(provider: OutOfFundsProviderEnum, resumedAt?: Date): InlineKeyboard {
  const label = resumedAt ? `✔️ Resumed ${localMinute(resumedAt)}` : '✅ Topped up — resume';

  return new InlineKeyboard().text(label, `${FUNDS_PREFIX}:${provider}`);
}
