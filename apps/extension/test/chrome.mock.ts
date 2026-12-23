import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { vi } from 'vitest';

/**
 * Address of the web UI the manifest of the specs names
 *
 * @type {string}
 */
export const WEB_URL = 'http://127.0.0.1:3001';

/**
 * Texts of the panel in English, the language a browser without a translation falls back to
 *
 * @type {Record<string, { message: string } | undefined>}
 */
const MESSAGES = JSON.parse(readFileSync(join(import.meta.dirname, '../static/_locales/en/messages.json'), 'utf8')) as Record<
  string,
  { message: string } | undefined
>;

/**
 * The part of the extension API the panel and the service worker use: the real English texts, the rest mocks
 *
 * @returns {object}
 */
export function chromeMock() {
  return {
    i18n: {
      getMessage: (key: string, value = ''): string => MESSAGES[key]?.message.replace(/\$ID\$/, () => value) ?? '',
      getUILanguage: (): string => 'en'
    },
    runtime: {
      getManifest: () => ({ homepage_url: WEB_URL }),
      sendMessage: vi.fn(async () => Promise.resolve()),
      onMessage: { addListener: vi.fn<(listener: (message: unknown) => void) => void>() }
    },
    tabs: {
      query: vi.fn(async (): Promise<{ url?: string; title?: string }[]> => Promise.resolve([])),
      onActivated: { addListener: vi.fn<(listener: () => void) => void>() },
      onUpdated: { addListener: vi.fn<(listener: (tabId: number, change: { url?: string }) => void) => void>() }
    },
    sidePanel: { open: vi.fn(async () => Promise.resolve()), setPanelBehavior: vi.fn(async () => Promise.resolve()) },
    commands: { onCommand: { addListener: vi.fn<(listener: (command: string, tab?: { windowId: number }) => void) => void>() } }
  };
}
