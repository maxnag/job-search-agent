import type { ConfigService } from '@nestjs/config';
import { UnrecoverableError } from 'bullmq';

import { OutOfFundsProviderEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { OUT_OF_FUNDS_ERROR_CODES } from '../../billing/constants/out-of-funds.constants.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import type { IJobErrorOptions } from '../interfaces/job-error-options.interface.js';

/**
 * Codes of errors another attempt cannot fix
 *
 * @type {readonly string[]}
 */
const PERMANENT_CODES: readonly string[] = [
  'ATS_POSTING_UNKNOWN',
  'ATS_RESPONSE_INVALID',
  'BRAVE_SEARCH_DISABLED',
  OUT_OF_FUNDS_ERROR_CODES[OutOfFundsProviderEnum.BRAVE],
  'BRAVE_SEARCH_UNAUTHORIZED',
  'FEED_INVALID',
  'JOB_MAIL_AUTH_FAILED',
  'JOB_MAIL_MESSAGE_GONE',
  'JOB_MAIL_NOT_CONFIGURED',
  'JOB_NAME_UNKNOWN',
  'LLM_OUTPUT_SCHEMA_INVALID',
  'LLM_OUTPUT_TRUNCATED',
  'PROFILE_PREFERENCES_INVALID',
  'SOURCE_NOT_FOUND',
  'SOURCE_URL_NOT_ATS',
  'TELEGRAM_NOT_CONFIGURED',
  'TELEGRAM_REFUSED',
  'VACANCY_NOT_FOUND',
  'VACANCY_TEXT_EMPTY'
];

/**
 * A message that starts with the code of this project — `VACANCY_TEXT_EMPTY: …`
 *
 * @type {RegExp}
 */
const CODED_MESSAGE = /^[A-Z][A-Z0-9_]*: /;

/**
 * Options of `toJobError` by default: every error keeps its stack
 *
 * @type {IJobErrorOptions}
 */
const KEEP_STACK: IJobErrorOptions = { messageOnly: false };

/**
 * The error a job throws: a permanent one becomes `UnrecoverableError`, so BullMQ fails the job without retrying it;
 * a transient one is kept and retried. BullMQ stores its `stack` with the job, and Bull Board shows it: with
 * `messageOnly`, an error of this project — its message starts with its code, a `CrawlError` too — keeps one line,
 * `Name: message`; an error of a library or the runtime keeps its whole stack
 *
 * @param {unknown} error
 * @param {IJobErrorOptions} [options]
 *
 * @returns {Error}
 */
export function toJobError(error: unknown, options: IJobErrorOptions = KEEP_STACK): Error {
  const jobError = classify(error);

  if (options.messageOnly && CODED_MESSAGE.test(jobError.message)) {
    jobError.stack = `${jobError.name}: ${jobError.message}`;
  }

  return jobError;
}

/**
 * Options of `toJobError` in the environment of the process: only production keeps the message alone
 *
 * @param {ConfigService<IEnv, true>} configService
 *
 * @returns {IJobErrorOptions}
 */
export function jobErrorOptions(configService: ConfigService<IEnv, true>): IJobErrorOptions {
  return { messageOnly: configService.get('NODE_ENV', { infer: true }) === 'production' };
}

/**
 * A permanent error as `UnrecoverableError`, a transient one as it is, a thrown value that is not an error wrapped
 *
 * @param {unknown} error
 *
 * @returns {Error}
 */
function classify(error: unknown): Error {
  if (error instanceof CrawlError) {
    return error.isRetryable ? error : new UnrecoverableError(error.message);
  }

  if (!(error instanceof Error)) {
    return new Error(String(error));
  }

  return PERMANENT_CODES.some(code => error.message.startsWith(`${code}:`)) ? new UnrecoverableError(error.message) : error;
}
