import type { ILinkCandidate } from '../../search/interfaces/link-candidate.interface.js';
import type { IListedPosition } from '../../search/interfaces/listed-position.interface.js';
import { VACANCY_FIELD_LIMITS, clipText } from '../../vacancies/helpers/vacancy-fields.helper.js';
import type { IJobAlertCard, IJobAlertCards } from '../interfaces/job-alert-card.interface.js';
import { LINKEDIN_LINK_RULE } from '../links/linkedin.link-rule.js';

/**
 * Line that separates the cards of a job alert, once trimmed
 *
 * @type {RegExp}
 */
const CARD_SEPARATOR = /^-{10,}$/;

/**
 * Line of a card that holds the link of its vacancy
 *
 * @type {RegExp}
 */
const VIEW_JOB_LINE = /^View job:\s*(\S+)\s*$/i;

/**
 * Line that opens the introduction of an alert above its first card: `Hi <name>,`
 *
 * @type {RegExp}
 */
const GREETING_LINE = /^(hi|hello|dear)\b.*,$/i;

/**
 * Line of the introduction after the greeting: a sentence ends with a full stop, a title, a company or a place does not
 *
 * @type {RegExp}
 */
const SENTENCE_LINE = /\.$/;

/**
 * The blocks of the plain text between the separator lines, each as its trimmed lines without the empty ones
 *
 * @param {string} text
 *
 * @returns {string[][]}
 */
function cardBlocks(text: string): string[][] {
  const blocks: string[][] = [[]];

  for (const line of text.split('\n').map(raw => raw.trim())) {
    if (CARD_SEPARATOR.test(line)) {
      blocks.push([]);
    } else if (line !== '') {
      blocks.at(-1)?.push(line);
    }
  }

  return blocks;
}

/**
 * The lines of a block without the introduction some alerts put above their first card: the greeting and the sentences
 * after it. A block that does not open with a greeting is returned as it is
 *
 * @param {readonly string[]} lines
 *
 * @returns {readonly string[]}
 */
function withoutIntroduction(lines: readonly string[]): readonly string[] {
  if (!GREETING_LINE.test(lines[0] ?? '')) {
    return lines;
  }

  let start = 1;

  while (start < lines.length && SENTENCE_LINE.test(lines[start] ?? '')) {
    start++;
  }

  return lines.slice(start);
}

/**
 * One card of a block of the plain text: the title, the company and the place on the first lines, the link on its own
 * line below; undefined for a block with no vacancy link, null for one whose lines do not match
 *
 * @param {readonly string[]} lines
 *
 * @returns {IJobAlertCard | null | undefined}
 */
function readCard(lines: readonly string[]): IJobAlertCard | null | undefined {
  const linkIndex = lines.findIndex(line => VIEW_JOB_LINE.test(line));

  if (linkIndex === -1) {
    return undefined;
  }

  const href = VIEW_JOB_LINE.exec(lines[linkIndex] ?? '')?.[1] ?? '';
  const parsed = URL.parse(href);
  const url = parsed && LINKEDIN_LINK_RULE.matches(parsed.hostname.toLowerCase()) ? LINKEDIN_LINK_RULE.canonicalURL(parsed, '') : undefined;
  const [title, company, place] = lines.slice(0, linkIndex);

  if (!url || !title || !company) {
    return url ? null : undefined;
  }

  return { url, title, company, place: place ?? '' };
}

/**
 * The vacancy cards of the plain text of a LinkedIn job alert: blocks between lines of dashes, each with the title,
 * the company and the place on its first lines and `View job: <url>` below, the first one sometimes under a greeting
 * and a sentence of introduction, which are dropped. A block without a LinkedIn vacancy link
 * is not a card; one with a link but too few lines is counted as malformed
 *
 * @param {string} text
 *
 * @returns {IJobAlertCards}
 */
export function jobAlertCards(text: string): IJobAlertCards {
  const byURL = new Map<string, IJobAlertCard>();
  let malformed = 0;

  for (const block of cardBlocks(text)) {
    const card = readCard(withoutIntroduction(block));

    if (card === null) {
      malformed++;

      continue;
    }

    if (card && !byURL.has(card.url)) {
      byURL.set(card.url, card);
    }
  }

  return { cards: [...byURL.values()], malformed };
}

/**
 * The link the LLM classifies for a card: the title as its text, the title, company and place as the text around it
 *
 * @param {IJobAlertCard} card
 *
 * @returns {ILinkCandidate}
 */
export function jobAlertCandidate(card: IJobAlertCard): ILinkCandidate {
  return { url: card.url, text: card.title, context: [card.title, card.company, card.place].filter(Boolean).join(' · ') };
}

/**
 * The positions the LLM classified with the title and the company of their cards — as the alert writes them, never as
 * the LLM retold them
 *
 * @param {readonly IListedPosition[]} positions
 * @param {readonly IJobAlertCard[]} cards
 *
 * @returns {IListedPosition[]}
 */
export function withCardNames(positions: readonly IListedPosition[], cards: readonly IJobAlertCard[]): IListedPosition[] {
  const byURL = new Map(cards.map(card => [card.url, card]));

  return positions.map(position => {
    const card = byURL.get(position.url);

    return card
      ? {
          ...position,
          title: clipText(card.title, VACANCY_FIELD_LIMITS.title),
          company: clipText(card.company, VACANCY_FIELD_LIMITS.company)
        }
      : position;
  });
}
