import { type Cheerio, type CheerioAPI, load } from 'cheerio';

import type { IFeedEntry } from '../interfaces/feed-entry.interface.js';

/**
 * Elements selected by cheerio, as its traversal returns them — cheerio does not export the element type itself
 */
type ElementSelection = ReturnType<Cheerio<never>['parent']>;

/**
 * The link, title and date of an entry as the feed writes them
 */
interface IRawEntry {
  /**
   * Link, as written
   *
   * @var {string}
   */
  readonly link: string;

  /**
   * Title
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * Date, as written
   *
   * @var {string}
   */
  readonly date: string;
}

/**
 * Protocols a vacancy link may have
 *
 * @type {ReadonlySet<string>}
 */
const WEB_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:']);

/**
 * Relation of the Atom link that leads to the page of the entry
 *
 * @type {string}
 */
const ATOM_ALTERNATE = 'alternate';

/**
 * The entries of an RSS 2.0 or Atom feed, by code: the link, the title and the date of each. A link that is not
 * http(s), leads to another host than the feed or repeats an earlier one is left out; so is an entry without a title.
 * `undefined` when the document is neither an RSS nor an Atom feed
 *
 * @param {string} xml
 * @param {string} feedURL Address of the feed — the base of relative links and the only host taken
 *
 * @returns {IFeedEntry[] | undefined}
 */
export function parseFeed(xml: string, feedURL: string): IFeedEntry[] | undefined {
  const $ = load(xml, { xml: true });
  const isRSS = $.root().children('rss').length > 0;

  if (!isRSS && $.root().children('feed').length === 0) {
    return undefined;
  }

  const raw = isRSS
    ? $('rss > channel > item')
        .toArray()
        .map(item => rssEntry($(item)))
    : $('feed > entry')
        .toArray()
        .map(entry => atomEntry($, $(entry)));
  const host = new URL(feedURL).host;
  const seen = new Set<string>();
  const entries: IFeedEntry[] = [];

  for (const entry of raw) {
    const url = absoluteURL(entry.link, feedURL);

    if (!url || url.host !== host || !entry.title || seen.has(url.href)) {
      continue;
    }

    seen.add(url.href);
    entries.push({ url: url.href, title: entry.title, publishedAt: date(entry.date) });
  }

  return entries;
}

/**
 * The link, title and date of an RSS item — its `<link>`, or its `<guid>` when the link is empty
 *
 * @param {ElementSelection} item
 *
 * @returns {IRawEntry}
 */
function rssEntry(item: ElementSelection): IRawEntry {
  return { link: text(item, 'link') || text(item, 'guid'), title: text(item, 'title'), date: text(item, 'pubDate') };
}

/**
 * The link, title and date of an Atom entry — the `href` of its `<link>` with `rel="alternate"` or without `rel`
 *
 * @param {CheerioAPI} $
 * @param {ElementSelection} entry
 *
 * @returns {IRawEntry}
 */
function atomEntry($: CheerioAPI, entry: ElementSelection): IRawEntry {
  const link = entry
    .children('link')
    .toArray()
    .map(element => $(element))
    .find(element => (element.attr('rel') ?? ATOM_ALTERNATE) === ATOM_ALTERNATE)
    ?.attr('href');

  return { link: link?.trim() ?? '', title: text(entry, 'title'), date: text(entry, 'published') || text(entry, 'updated') };
}

/**
 * The trimmed text of the first child element of a name, empty when there is none
 *
 * @param {ElementSelection} parent
 * @param {string} name
 *
 * @returns {string}
 */
function text(parent: ElementSelection, name: string): string {
  return parent.children(name).first().text().trim();
}

/**
 * A link resolved against the feed, undefined when it is broken or not http(s)
 *
 * @param {string} link
 * @param {string} base
 *
 * @returns {URL | undefined}
 */
function absoluteURL(link: string, base: string): URL | undefined {
  const url = link ? URL.parse(link, base) : null;

  return url && WEB_PROTOCOLS.has(url.protocol) ? url : undefined;
}

/**
 * A date of the feed, null when it is empty or broken
 *
 * @param {string} value
 *
 * @returns {Date | null}
 */
function date(value: string): Date | null {
  const parsed = value ? new Date(value) : null;

  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
}
