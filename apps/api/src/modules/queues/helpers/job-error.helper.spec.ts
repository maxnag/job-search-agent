import { UnrecoverableError } from 'bullmq';
import { describe, expect, it } from 'vitest';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlError } from '../../crawler/errors/crawl.error.js';
import { jobErrorOptions, toJobError } from './job-error.helper.js';

const MESSAGE_ONLY = { messageOnly: true };

describe('toJobError', () => {
  it('keeps a transient crawl failure retryable', () => {
    const error = new CrawlError(CrawlErrorCodeEnum.FETCH_FAILED, 'timeout');

    expect(toJobError(error)).toBe(error);
  });

  it.each([CrawlErrorCodeEnum.ROBOTS_DISALLOWED, CrawlErrorCodeEnum.PRIVATE_ADDRESS, CrawlErrorCodeEnum.FETCH_HTTP_ERROR])(
    'stops the retries of a %s crawl failure',
    code => {
      const result = toJobError(new CrawlError(code, 'careers.example.com'));

      expect(result).toBeInstanceOf(UnrecoverableError);
      expect(result.message).toBe(`${code}: careers.example.com`);
    }
  );

  it.each([
    'ATS_POSTING_UNKNOWN',
    'ATS_RESPONSE_INVALID',
    'BRAVE_SEARCH_DISABLED',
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
  ])('stops the retries of a %s error', code => {
    expect(toJobError(new Error(`${code}: details`))).toBeInstanceOf(UnrecoverableError);
  });

  it.each(['BRAVE_SEARCH_RATE_LIMITED', 'BRAVE_SEARCH_FAILED'])('keeps a %s error retryable — the quota and the network recover', code => {
    const error = new Error(`${code}: HTTP 429`);

    expect(toJobError(error)).toBe(error);
  });

  it('keeps any other error retryable, a code only mentioned inside the message too', () => {
    const error = new Error('Ollama busy, not VACANCY_NOT_FOUND: x');

    expect(toJobError(error)).toBe(error);
  });

  it('wraps a thrown value that is not an error', () => {
    const result = toJobError('boom');

    expect(result).toBeInstanceOf(Error);
    expect(result).not.toBeInstanceOf(UnrecoverableError);
    expect(result.message).toBe('boom');
  });
});

describe('toJobError — the stack a failed job keeps', () => {
  it('keeps the whole stack of every error by default', () => {
    const result = toJobError(new Error('VACANCY_NOT_FOUND: 7'));

    expect(result.stack?.split('\n').length).toBeGreaterThan(1);
  });

  it('keeps only name and message of a permanent error with a code', () => {
    expect(toJobError(new Error('VACANCY_NOT_FOUND: 7'), MESSAGE_ONLY).stack).toBe('UnrecoverableError: VACANCY_NOT_FOUND: 7');
  });

  it('keeps only name and message of a retryable error with a code, and still retries it', () => {
    const error = new Error('BRAVE_SEARCH_FAILED: HTTP 503');
    const result = toJobError(error, MESSAGE_ONLY);

    expect(result).toBe(error);
    expect(result.stack).toBe('Error: BRAVE_SEARCH_FAILED: HTTP 503');
  });

  it('keeps only name and message of a crawl failure, retryable or not', () => {
    expect(toJobError(new CrawlError(CrawlErrorCodeEnum.FETCH_FAILED, 'timeout'), MESSAGE_ONLY).stack).toBe(
      'CrawlError: FETCH_FAILED: timeout'
    );
    expect(toJobError(new CrawlError(CrawlErrorCodeEnum.FETCH_HTTP_ERROR, 'HTTP 404'), MESSAGE_ONLY).stack).toBe(
      'UnrecoverableError: FETCH_HTTP_ERROR: HTTP 404'
    );
  });

  it.each([
    ['an error of the runtime', new TypeError("Cannot read properties of undefined (reading 'id')")],
    ['a code inside the message, not at its start', new Error('Ollama busy, not VACANCY_NOT_FOUND: x')],
    ['a lowercase prefix', new Error('connect: ECONNREFUSED 127.0.0.1:5432')]
  ])('keeps the whole stack of %s', (_case, error) => {
    expect(toJobError(error, MESSAGE_ONLY).stack?.split('\n').length).toBeGreaterThan(1);
  });
});

describe('jobErrorOptions', () => {
  it.each([
    ['production', true],
    ['development', false],
    ['test', false]
  ])('keeps the message alone in %s: %s', (nodeEnv, messageOnly) => {
    expect(jobErrorOptions(createConfigMock({ NODE_ENV: nodeEnv }))).toEqual({ messageOnly });
  });
});
