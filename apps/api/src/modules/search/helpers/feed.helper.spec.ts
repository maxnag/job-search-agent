import { describe, expect, it } from 'vitest';

import { parseFeed } from './feed.helper.js';

const RSS_URL = 'https://jobs.example.com/rss/?keyword=node';

const ATOM_URL = 'https://jobs.example.com/feed.atom';

/**
 * An RSS 2.0 document with the given items
 *
 * @param {...string} items Markup of the items
 *
 * @returns {string}
 */
function rss(...items: string[]): string {
  return (
    '<?xml version="1.0" encoding="utf-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>' +
    '<title>Jobs</title><link>https://jobs.example.com/</link><atom:link href="https://jobs.example.com/rss/" rel="self"/>' +
    `${items.join('')}</channel></rss>`
  );
}

/**
 * An Atom document with the given entries
 *
 * @param {...string} entries Markup of the entries
 *
 * @returns {string}
 */
function atom(...entries: string[]): string {
  return `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Jobs</title>${entries.join('')}</feed>`;
}

describe('parseFeed', () => {
  describe('RSS 2.0', () => {
    it('takes the link, the title and the date of each item', () => {
      const xml = rss(
        '<item><title>Backend Developer</title><link>https://jobs.example.com/jobs/1-backend/</link>' +
          '<guid>https://jobs.example.com/jobs/1-backend/</guid><pubDate>Thu, 10 Dec 2026 09:30:20 +0200</pubDate>' +
          '<description>&lt;p&gt;Text&lt;/p&gt;</description></item>'
      );

      expect(parseFeed(xml, RSS_URL)).toEqual([
        { url: 'https://jobs.example.com/jobs/1-backend/', title: 'Backend Developer', publishedAt: new Date('2026-12-10T07:30:20Z') }
      ]);
    });

    it('takes the guid when the link is empty', () => {
      const xml = rss('<item><title>QA Engineer</title><link></link><guid>https://jobs.example.com/jobs/2/</guid></item>');

      expect(parseFeed(xml, RSS_URL)?.map(entry => entry.url)).toEqual(['https://jobs.example.com/jobs/2/']);
    });

    it('resolves a relative link against the feed', () => {
      const xml = rss('<item><title>QA Engineer</title><link>/jobs/3/</link></item>');

      expect(parseFeed(xml, RSS_URL)?.map(entry => entry.url)).toEqual(['https://jobs.example.com/jobs/3/']);
    });

    it('gives a null date when the date is missing or broken', () => {
      const xml = rss(
        '<item><title>A</title><link>https://jobs.example.com/jobs/4/</link></item>',
        '<item><title>B</title><link>https://jobs.example.com/jobs/5/</link><pubDate>someday</pubDate></item>'
      );

      expect(parseFeed(xml, RSS_URL)?.map(entry => entry.publishedAt)).toEqual([null, null]);
    });

    it('gives an empty list for a feed without items', () => {
      expect(parseFeed(rss(), RSS_URL)).toEqual([]);
    });
  });

  describe('Atom', () => {
    it('takes the alternate link, the title and the publication date of each entry', () => {
      const xml = atom(
        '<entry><title>Frontend Developer</title><link rel="self" href="https://jobs.example.com/api/7"/>' +
          '<link rel="alternate" href="https://jobs.example.com/jobs/7/"/><published>2026-12-01T10:00:00Z</published>' +
          '<updated>2026-12-02T10:00:00Z</updated></entry>'
      );

      expect(parseFeed(xml, ATOM_URL)).toEqual([
        { url: 'https://jobs.example.com/jobs/7/', title: 'Frontend Developer', publishedAt: new Date('2026-12-01T10:00:00Z') }
      ]);
    });

    it('takes a link without rel and the update date when there is no publication date', () => {
      const xml = atom('<entry><title>Data Engineer</title><link href="/jobs/8/"/><updated>2026-12-03T08:00:00Z</updated></entry>');

      expect(parseFeed(xml, ATOM_URL)).toEqual([
        { url: 'https://jobs.example.com/jobs/8/', title: 'Data Engineer', publishedAt: new Date('2026-12-03T08:00:00Z') }
      ]);
    });

    it('leaves out an entry whose only link is not the page of the entry', () => {
      const xml = atom('<entry><title>Data Engineer</title><link rel="self" href="https://jobs.example.com/api/9"/></entry>');

      expect(parseFeed(xml, ATOM_URL)).toEqual([]);
    });
  });

  describe('what is left out', () => {
    it('leaves out a link to another host, a link that is not http(s), an entry without a title and a repeat', () => {
      const xml = rss(
        '<item><title>Elsewhere</title><link>https://other.example.org/jobs/1/</link></item>',
        '<item><title>Mail</title><link>mailto:hr@jobs.example.com</link></item>',
        '<item><title></title><link>https://jobs.example.com/jobs/10/</link></item>',
        '<item><title>Kept</title><link>https://jobs.example.com/jobs/11/</link></item>',
        '<item><title>Kept again</title><link>https://jobs.example.com/jobs/11/</link></item>'
      );

      expect(parseFeed(xml, RSS_URL)?.map(entry => entry.title)).toEqual(['Kept']);
    });

    it('answers undefined for a document that is neither RSS nor Atom', () => {
      expect(parseFeed('<!doctype html><html><body><a href="/jobs/1/">Job</a></body></html>', RSS_URL)).toBeUndefined();
      expect(parseFeed('', RSS_URL)).toBeUndefined();
    });
  });
});
