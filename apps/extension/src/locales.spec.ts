import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Keys of the texts of a language
 *
 * @param {string} language
 *
 * @returns {Set<string>}
 */
function keysOf(language: string): Set<string> {
  const messages = JSON.parse(readFileSync(join(import.meta.dirname, `../static/_locales/${language}/messages.json`), 'utf8')) as object;

  return new Set(Object.keys(messages));
}

describe('texts of the panel', () => {
  it('are the same in both languages', () => {
    expect(keysOf('uk')).toEqual(keysOf('en'));
  });
});
