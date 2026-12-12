import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { LLMProviderEnum } from '@job-agent/shared';

import { LLM_PROVIDER_REQUIRED_KEYS, envSchema } from './env.schema.js';

const BASE = {
  DATABASE_URL: 'postgres://user:password@localhost:5433/db',
  REDIS_HOST: 'localhost',
  REDIS_PORT: '6380',
  BULL_BOARD_PATH: '/queues',
  LLM_PROVIDER: 'anthropic',
  ANTHROPIC_API_KEY: 'test-key'
};

const PACKAGE_VERSION = (JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }).version;

const issues = (env: Record<string, string>): string[] => {
  const result = envSchema.safeParse(env);

  return result.success ? [] : result.error.issues.map(issue => issue.path.join('.'));
};

describe('envSchema', () => {
  it('accepts a complete environment and fills the defaults', () => {
    const env = envSchema.parse(BASE);

    expect(env).toMatchObject({
      NODE_ENV: 'development',
      APP_HOST: '127.0.0.1',
      APP_PORT: 3000,
      APP_VERSION: PACKAGE_VERSION,
      LLM_TIMEOUT_MS: 60000,
      RESUME_UPLOAD_MAX_BYTES: 10485760
    });
    expect(env.STORAGE_DIR).toBe(fileURLToPath(new URL('../../../../storage', import.meta.url)));
  });

  it('reads a relative STORAGE_DIR from the repository root and keeps an absolute one', () => {
    expect(envSchema.parse({ ...BASE, STORAGE_DIR: 'data/files' }).STORAGE_DIR).toBe(
      fileURLToPath(new URL('../../../../data/files', import.meta.url))
    );
    expect(envSchema.parse({ ...BASE, STORAGE_DIR: '/srv/storage' }).STORAGE_DIR).toBe('/srv/storage');
  });

  it('reads numbers from strings', () => {
    expect(envSchema.parse({ ...BASE, APP_PORT: '3500' }).APP_PORT).toBe(3500);
  });

  it('treats an empty value as a missing one', () => {
    expect(envSchema.parse({ ...BASE, APP_VERSION: '' }).APP_VERSION).toBe(PACKAGE_VERSION);
  });

  it('takes the version of the API package without APP_VERSION and keeps a given one', () => {
    expect(PACKAGE_VERSION).toMatch(/^\d+\.\d+\.\d+/);
    expect(envSchema.parse({ ...BASE, APP_VERSION: '9.9.9' }).APP_VERSION).toBe('9.9.9');
  });

  it('listens only on this machine unless told otherwise', () => {
    expect(envSchema.parse(BASE).APP_HOST).toBe('127.0.0.1');
    expect(envSchema.parse({ ...BASE, APP_HOST: '0.0.0.0' }).APP_HOST).toBe('0.0.0.0');
  });

  it('refuses an empty address instead of guessing one', () => {
    expect(issues({ ...BASE, APP_HOST: '' })).toEqual(['APP_HOST']);
  });

  it.each([
    [LLMProviderEnum.ANTHROPIC, { ANTHROPIC_API_KEY: '' }, 'ANTHROPIC_API_KEY'],
    [LLMProviderEnum.OLLAMA, { ANTHROPIC_API_KEY: '' }, 'OLLAMA_URL']
  ])('requires the key of the provider %s', (provider, overrides, key) => {
    expect(issues({ ...BASE, ...overrides, LLM_PROVIDER: provider })).toEqual([key]);
  });

  it('does not require the key of a provider not in use', () => {
    expect(issues({ ...BASE, LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://localhost:11434', ANTHROPIC_API_KEY: '' })).toEqual([]);
  });

  it.each(['DATABASE_URL', 'REDIS_HOST', 'BULL_BOARD_PATH'])('names the missing required key %s', key => {
    const env: Record<string, string> = { ...BASE };

    delete env[key];

    expect(issues(env)).toContain(key);
  });

  it('rejects an unknown provider', () => {
    expect(issues({ ...BASE, LLM_PROVIDER: 'openai' })).toContain('LLM_PROVIDER');
  });

  it('rejects a Bull Board path without a leading slash', () => {
    expect(issues({ ...BASE, BULL_BOARD_PATH: 'queues' })).toContain('BULL_BOARD_PATH');
  });
});

describe('envSchema — live updates of the web', () => {
  it('fills the coalescing window and the heartbeat', () => {
    expect(envSchema.parse(BASE)).toMatchObject({ UI_EVENTS_COALESCE_MS: 700, UI_EVENTS_HEARTBEAT_MS: 25_000 });
  });

  it('refuses a window or a heartbeat that is not positive', () => {
    expect(issues({ ...BASE, UI_EVENTS_COALESCE_MS: '0', UI_EVENTS_HEARTBEAT_MS: '-1' })).toEqual([
      'UI_EVENTS_COALESCE_MS',
      'UI_EVENTS_HEARTBEAT_MS'
    ]);
  });
});

describe('envSchema — crawling and Telegram', () => {
  it('fills the defaults of the crawler, the search and the sweep', () => {
    expect(envSchema.parse(BASE)).toMatchObject({
      CRAWL_DELAY_MIN_MS: 3000,
      CRAWL_DELAY_MAX_MS: 9000,
      SEARCH_INTERVAL_MS: 10_800_000,
      NOTIFY_SWEEP_MS: 300_000,
      SHUTDOWN_JOB_WAIT_MS: 10_000
    });
    expect(envSchema.parse(BASE).RENDER_BROWSER_CHANNEL).toBeUndefined();
  });

  it('keeps the schedulers quiet from 21 to 7 unless told otherwise, an hour of a day only', () => {
    expect(envSchema.parse(BASE)).toMatchObject({ QUIET_HOURS_START: 21, QUIET_HOURS_END: 7 });
    expect(envSchema.parse({ ...BASE, QUIET_HOURS_START: '0', QUIET_HOURS_END: '23' })).toMatchObject({
      QUIET_HOURS_START: 0,
      QUIET_HOURS_END: 23
    });
    expect(issues({ ...BASE, QUIET_HOURS_START: '24', QUIET_HOURS_END: '-1' })).toEqual(['QUIET_HOURS_START', 'QUIET_HOURS_END']);
  });

  it('takes the intervals of whole minutes or hours that divide their cycle — an hour or a day — and refuses the others', () => {
    expect(issues({ ...BASE, JOB_MAIL_INTERVAL_MS: '3600000', NOTIFY_SWEEP_MS: '60000', SEARCH_INTERVAL_MS: '86400000' })).toEqual([]);
    expect(issues({ ...BASE, JOB_MAIL_INTERVAL_MS: '2700000', NOTIFY_SWEEP_MS: '7200000', SEARCH_INTERVAL_MS: '18000000' })).toEqual([
      'JOB_MAIL_INTERVAL_MS',
      'NOTIFY_SWEEP_MS',
      'SEARCH_INTERVAL_MS'
    ]);
    expect(envSchema.safeParse({ ...BASE, SEARCH_INTERVAL_MS: '18000000' }).error?.issues[0]?.message).toBe(
      'must divide 86400000: one of 3600000, 7200000, 10800000, 14400000, 21600000, 28800000, 43200000, 86400000'
    );
  });

  it('refuses an interval that is not a whole number of its unit', () => {
    expect(issues({ ...BASE, NOTIFY_SWEEP_MS: '90000', SEARCH_INTERVAL_MS: '5400000' })).toEqual(['NOTIFY_SWEEP_MS', 'SEARCH_INTERVAL_MS']);
  });

  it('accepts equal crawl pauses and refuses a lower bound above the upper one', () => {
    expect(issues({ ...BASE, CRAWL_DELAY_MIN_MS: '5000', CRAWL_DELAY_MAX_MS: '5000' })).toEqual([]);
    expect(issues({ ...BASE, CRAWL_DELAY_MIN_MS: '5001', CRAWL_DELAY_MAX_MS: '5000' })).toEqual(['CRAWL_DELAY_MAX_MS']);
  });

  it('accepts a system browser channel and refuses an unknown one', () => {
    expect(envSchema.parse({ ...BASE, RENDER_BROWSER_CHANNEL: 'chrome' }).RENDER_BROWSER_CHANNEL).toBe('chrome');
    expect(issues({ ...BASE, RENDER_BROWSER_CHANNEL: 'chrom' })).toEqual(['RENDER_BROWSER_CHANNEL']);
  });

  it('accepts a bot token with a chat id, a channel id included', () => {
    expect(issues({ ...BASE, TELEGRAM_BOT_TOKEN: '123456789:AAF-fictional_secret', TELEGRAM_CHAT_ID: '-1001234567890' })).toEqual([]);
    expect(issues({ ...BASE, TELEGRAM_BOT_TOKEN: '123456789:AAF-fictional_secret', TELEGRAM_CHAT_ID: '42' })).toEqual([]);
  });

  it('accepts neither of them — Telegram switched off', () => {
    expect(issues({ ...BASE, TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '' })).toEqual([]);
  });

  it.each([
    ['a token without a chat id', { TELEGRAM_BOT_TOKEN: '123456789:AAF-fictional_secret' }],
    ['a chat id without a token', { TELEGRAM_CHAT_ID: '42' }]
  ])('refuses %s', (_case, telegram: Record<string, string>) => {
    expect(issues({ ...BASE, ...telegram })).toEqual(['TELEGRAM_CHAT_ID']);
  });

  it.each(['AAF-fictional_secret', 'bot123:abc', '123456789 AAF'])('refuses the bot token %j, which @BotFather never gives', token => {
    expect(issues({ ...BASE, TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: '42' })).toContain('TELEGRAM_BOT_TOKEN');
  });

  it.each(['@channel', '12a', '--1'])('refuses the chat id %j', chatId => {
    expect(issues({ ...BASE, TELEGRAM_BOT_TOKEN: '123456789:AAF-fictional_secret', TELEGRAM_CHAT_ID: chatId })).toContain(
      'TELEGRAM_CHAT_ID'
    );
  });
});

describe('LLM_PROVIDER_REQUIRED_KEYS', () => {
  it('names a required key for every provider', () => {
    const byName = (first: string, second: string): number => first.localeCompare(second);

    expect(Object.keys(LLM_PROVIDER_REQUIRED_KEYS).sort(byName)).toEqual(Object.values(LLMProviderEnum).sort(byName));
  });
});
