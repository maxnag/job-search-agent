import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { z } from 'zod';

import { JobMailProviderEnum, LLMProviderEnum, LogLevelEnum } from '@job-agent/shared';

import { BrowserChannelEnum } from '../modules/crawler/enums/browser-channel.enum.js';
import { HOURS_IN_DAY, HOUR_MS, MINUTES_IN_HOUR, MINUTE_MS } from '../modules/queues/constants/day.constants.js';
import { cycleDivisors, dividesCycle } from '../modules/queues/helpers/day-schedule.helper.js';

/**
 * Root of the repository — `src/config` or `dist/config` of `apps/api` is four levels below it. The API runs in
 * `apps/api`, the commands in the root: a relative path of the settings is read from here, so both see one folder
 *
 * @type {string}
 */
const REPOSITORY_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

/**
 * Version of the API package — `src/config` or `dist/config` is two levels below `apps/api`. Release-please bumps it,
 * so the version is right without `APP_VERSION`; launchd starts `node` directly, `npm_package_version` is never set
 *
 * @type {string}
 */
const PACKAGE_VERSION = z
  .object({ version: z.string().min(1) })
  .parse(JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))).version;

/**
 * Treat an empty value (`KEY=` in `.env`) as a missing one
 *
 * @param {unknown} value
 *
 * @returns {unknown}
 */
function emptyToUndefined(value: unknown): unknown {
  return value === '' ? undefined : value;
}

/**
 * The key each LLM provider cannot start without. A `Record` over the enum: a new provider without an entry here does
 * not compile, so the start-up check never forgets it
 *
 * @type {Readonly<Record<LLMProviderEnum, 'ANTHROPIC_API_KEY' | 'OLLAMA_URL'>>}
 */
export const LLM_PROVIDER_REQUIRED_KEYS: Readonly<Record<LLMProviderEnum, 'ANTHROPIC_API_KEY' | 'OLLAMA_URL'>> = {
  [LLMProviderEnum.ANTHROPIC]: 'ANTHROPIC_API_KEY',
  [LLMProviderEnum.OLLAMA]: 'OLLAMA_URL'
};

/**
 * User-Agent of a regular desktop browser — the crawler presents itself as one
 *
 * @type {string}
 */
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36';

/**
 * Positive integer read from a string variable
 *
 * @returns {z.ZodCoercedNumber<unknown>}
 */
function positiveInt() {
  return z.coerce.number().int().positive();
}

/**
 * An hour of a day, 0–23
 *
 * @returns {z.ZodCoercedNumber<unknown>}
 */
function hourOfDay() {
  return z.coerce
    .number()
    .int()
    .min(0)
    .max(HOURS_IN_DAY - 1);
}

/**
 * The interval of a scheduler, in milliseconds, must be a whole number of its unit that divides its cycle, so the runs
 * fall on the same minutes or hours every day
 *
 * @param {z.RefinementCtx} context
 * @param {[string, number, number, number]} interval The key, its value, the unit in milliseconds — a minute or an
 * hour — and the cycle in units it divides — 60 minutes or 24 hours
 *
 * @returns {void}
 */
function checkInterval(context: z.RefinementCtx, [key, valueMs, unitMs, cycle]: [string, number, number, number]): void {
  if (!dividesCycle(valueMs / unitMs, cycle)) {
    const allowed = cycleDivisors(cycle).map(step => step * unitMs);

    context.addIssue({ code: 'custom', path: [key], message: `must divide ${cycle * unitMs}: one of ${allowed.join(', ')}` });
  }
}

/**
 * Environment of the API, validated on start — the application does not start without a required key
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_HOST: z.string().min(1).default('127.0.0.1'),
    APP_PORT: positiveInt().default(3000),
    APP_VERSION: z.preprocess(emptyToUndefined, z.string().default(PACKAGE_VERSION)),

    LOG_LEVEL: z.enum(LogLevelEnum).default(LogLevelEnum.INFO),
    OTEL_EXPORTER_OTLP_ENDPOINT: z.preprocess(emptyToUndefined, z.url().optional()),
    OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: z.preprocess(emptyToUndefined, z.url().optional()),
    OTEL_RESOURCE_ATTRIBUTES: z.preprocess(emptyToUndefined, z.string().optional()),
    /** 3 seconds */
    PROMETHEUS_TIMEOUT_MS: positiveInt().default(3000),
    /** 15 seconds */
    METRICS_EXPORT_INTERVAL_MS: positiveInt().default(15_000),
    DOCKER_DATA_DIRECTORY: z.preprocess(emptyToUndefined, z.string().optional()),

    DATABASE_URL: z.url(),
    /** 5 seconds */
    DATABASE_CONNECTION_TIMEOUT_MS: positiveInt().default(5000),

    REDIS_HOST: z.string().min(1),
    REDIS_PORT: positiveInt(),
    BULL_BOARD_PATH: z.string().startsWith('/'),
    JOB_ATTEMPTS: positiveInt().default(3),
    /** 1 minute */
    JOB_BACKOFF_MS: positiveInt().default(60_000),
    /** 2 seconds */
    QUEUE_ADD_TIMEOUT_MS: positiveInt().default(2000),
    /** 10 seconds */
    SHUTDOWN_JOB_WAIT_MS: positiveInt().default(10_000),

    LLM_PROVIDER: z.enum(LLMProviderEnum),
    /** 1 minute */
    LLM_TIMEOUT_MS: positiveInt().default(60_000),
    ANTHROPIC_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    OLLAMA_URL: z.preprocess(emptyToUndefined, z.url().optional()),
    EXTRACT_CONCURRENCY: positiveInt().default(1),

    /** 3 seconds */
    HEALTH_CHECK_TIMEOUT_MS: positiveInt().default(3000),

    /** 700 milliseconds */
    UI_EVENTS_COALESCE_MS: positiveInt().default(700),
    /** 25 seconds */
    UI_EVENTS_HEARTBEAT_MS: positiveInt().default(25_000),

    STORAGE_DIR: z
      .string()
      .min(1)
      .default('storage')
      .transform(dir => resolve(REPOSITORY_ROOT, dir)),
    RESUME_UPLOAD_MAX_BYTES: positiveInt().default(10485760),

    HTTP_USER_AGENT: z.preprocess(emptyToUndefined, z.string().min(1).default(DEFAULT_USER_AGENT)),
    /** 20 seconds */
    HTTP_TIMEOUT_MS: positiveInt().default(20_000),
    /** 3 seconds */
    CRAWL_DELAY_MIN_MS: positiveInt().default(3000),
    /** 9 seconds */
    CRAWL_DELAY_MAX_MS: positiveInt().default(9000),
    /** 1 second */
    CRAWL_API_DELAY_MIN_MS: positiveInt().default(1000),
    /** 2 seconds */
    CRAWL_API_DELAY_MAX_MS: positiveInt().default(2000),
    /** 1 day */
    ROBOTS_CACHE_TTL_MS: positiveInt().default(86_400_000),

    RENDER_BROWSER_CHANNEL: z.preprocess(emptyToUndefined, z.enum(BrowserChannelEnum).optional()),
    RENDER_MAX_SCROLLS: positiveInt().default(20),
    /** 1 minute */
    RENDER_TIMEOUT_MS: positiveInt().default(60_000),
    /** 2.5 seconds */
    RENDER_SCROLL_WAIT_MS: positiveInt().default(2500),

    APPLY_BROWSER_ENABLED: z.preprocess(emptyToUndefined, z.stringbool().default(false)),
    APPLY_BROWSER_CHANNEL: z.preprocess(emptyToUndefined, z.enum(BrowserChannelEnum).optional()),
    APPLY_BROWSER_PROFILE_DIR: z
      .string()
      .min(1)
      .default('storage/apply-browser')
      .transform(dir => resolve(REPOSITORY_ROOT, dir)),
    /** 30 seconds */
    APPLY_FILL_TIMEOUT_MS: positiveInt().default(30_000),

    QUIET_HOURS_START: hourOfDay().default(21),
    QUIET_HOURS_END: hourOfDay().default(7),

    /** 3 hours */
    SEARCH_INTERVAL_MS: positiveInt().default(10_800_000),
    /** 30 minutes */
    SEARCH_JITTER_MS: z.coerce.number().int().nonnegative().default(1_800_000),
    LISTING_MAX_PAGES: positiveInt().default(10),
    LISTING_MAX_LINKS: positiveInt().default(500),
    LISTING_BATCH_SIZE: positiveInt().default(100),
    /** 7 days */
    LISTING_LINK_FORGET_MS: positiveInt().default(604_800_000),
    FEED_PAGE_READS_PER_SCAN: positiveInt().default(30),
    /** 1 day */
    VACANCY_RECHECK_MS: positiveInt().default(86_400_000),
    VACANCY_TEXT_MAX_CHARS: positiveInt().default(30000),
    VACANCY_MIN_TEXT_CHARS: positiveInt().default(200),
    VACANCY_EXTRACT_MAX_FAILURES: positiveInt().default(3),

    TELEGRAM_BOT_TOKEN: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .regex(/^\d+:[\w-]+$/, 'expected <bot id>:<secret> from @BotFather')
        .optional()
    ),
    TELEGRAM_CHAT_ID: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .regex(/^-?\d+$/)
        .optional()
    ),
    /** 5 minutes */
    NOTIFY_SWEEP_MS: positiveInt().default(300_000),

    BRAVE_SEARCH_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    DISCOVER_MAX_QUERIES: positiveInt().default(40),
    DISCOVER_CRON: z.preprocess(emptyToUndefined, z.string().min(1).default('0 8 * * 0-4')),
    CANDIDATE_CHECK_CRON: z.preprocess(emptyToUndefined, z.string().min(1).default('0 10 * * *')),
    /** 10 seconds */
    DISCOVER_BOARD_TIMEOUT_MS: positiveInt().default(10_000),
    DISCOVER_MAX_CARDS: positiveInt().default(10),

    JOB_MAIL_PROVIDER: z.enum(JobMailProviderEnum).default(JobMailProviderEnum.IMAP),
    JOB_MAIL_IMAP_HOST: z.preprocess(emptyToUndefined, z.string().min(1).default('imap.gmail.com')),
    JOB_MAIL_IMAP_PORT: positiveInt().default(993),
    JOB_MAIL_IMAP_USER: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    JOB_MAIL_IMAP_PASSWORD: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    JOB_MAIL_IMAP_MAILBOX: z.preprocess(emptyToUndefined, z.string().min(1).default('INBOX')),
    JOB_MAIL_IMAP_DONE_MAILBOX: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    /** 1 day */
    JOB_MAIL_LOOKBACK_MS: positiveInt().default(86_400_000),
    JOB_MAIL_MAX_MESSAGES: positiveInt().default(100),
    JOB_MAIL_TRIAGE_BATCH_SIZE: positiveInt().default(50),
    /** 30 minutes */
    JOB_MAIL_INTERVAL_MS: positiveInt().default(1_800_000),
    /** 30 seconds */
    JOB_MAIL_TIMEOUT_MS: positiveInt().default(30_000),
    /** 14 days */
    MAIL_REPLY_MATCH_WINDOW_MS: positiveInt().default(1_209_600_000),

    MCP_MAX_ROWS: positiveInt().default(50)
  })
  .superRefine((env, context) => {
    const key = LLM_PROVIDER_REQUIRED_KEYS[env.LLM_PROVIDER];

    if (!env[key]) {
      context.addIssue({ code: 'custom', path: [key], message: `required when LLM_PROVIDER=${env.LLM_PROVIDER}` });
    }

    if (Boolean(env.TELEGRAM_BOT_TOKEN) !== Boolean(env.TELEGRAM_CHAT_ID)) {
      context.addIssue({ code: 'custom', path: ['TELEGRAM_CHAT_ID'], message: 'TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID go together' });
    }

    if (env.CRAWL_DELAY_MIN_MS > env.CRAWL_DELAY_MAX_MS) {
      context.addIssue({ code: 'custom', path: ['CRAWL_DELAY_MAX_MS'], message: 'must not be less than CRAWL_DELAY_MIN_MS' });
    }

    if (env.CRAWL_API_DELAY_MIN_MS > env.CRAWL_API_DELAY_MAX_MS) {
      context.addIssue({ code: 'custom', path: ['CRAWL_API_DELAY_MAX_MS'], message: 'must not be less than CRAWL_API_DELAY_MIN_MS' });
    }

    checkInterval(context, ['JOB_MAIL_INTERVAL_MS', env.JOB_MAIL_INTERVAL_MS, MINUTE_MS, MINUTES_IN_HOUR]);
    checkInterval(context, ['NOTIFY_SWEEP_MS', env.NOTIFY_SWEEP_MS, MINUTE_MS, MINUTES_IN_HOUR]);
    checkInterval(context, ['SEARCH_INTERVAL_MS', env.SEARCH_INTERVAL_MS, HOUR_MS, HOURS_IN_DAY]);
  });

/**
 * Validated environment of the API, the type parameter of `ConfigService`
 */
export type IEnv = z.infer<typeof envSchema>;
