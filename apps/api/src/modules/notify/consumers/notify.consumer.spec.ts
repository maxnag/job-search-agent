import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { type Job, UnrecoverableError } from 'bullmq';
import { GrammyError } from 'grammy';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { JobNameEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { createRequestContextMock } from '../../../../test/request-context.mock.js';
import { RequestContextService } from '../../logging/services/request-context.service.js';
import { RedisService } from '../../redis/services/redis.service.js';
import { NotificationService } from '../services/notification.service.js';
import { NotifyConsumer } from './notify.consumer.js';

/**
 * A notify job
 *
 * @param {JobNameEnum} name
 * @param {Record<string, unknown>} data
 *
 * @returns {Job<Record<string, unknown>, unknown, JobNameEnum>}
 */
function job(name: JobNameEnum, data: Record<string, unknown> = {}): Job<Record<string, unknown>, unknown, JobNameEnum> {
  return createMock<Job<Record<string, unknown>, unknown, JobNameEnum>>({ id: '1', name, data, attemptsMade: 1, opts: { attempts: 3 } });
}

/**
 * An error of the Telegram Bot API
 *
 * @param {number} code
 *
 * @returns {GrammyError}
 */
function telegramError(code: number): GrammyError {
  return new GrammyError(
    'Call to sendMessage failed',
    { ok: false, error_code: code, description: 'Bad Request: chat not found' },
    'sendMessage',
    {}
  );
}

describe('NotifyConsumer (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: NotifyConsumer;
  let notifications: DeepMocked<NotificationService>;

  const env: Record<string, unknown> = { NODE_ENV: 'development' };

  beforeEach(async () => {
    env.NODE_ENV = 'development';
    notifications = createMock<NotificationService>();
    moduleFixture = await Test.createTestingModule({
      providers: [
        { provide: RequestContextService, useValue: createRequestContextMock() },
        NotifyConsumer,
        { provide: NotificationService, useValue: notifications },
        { provide: ConfigService, useValue: createConfigMock(env) },
        { provide: RedisService, useValue: createMock<RedisService>() }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(NotifyConsumer);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('process', () => {
    it('sends a match card', async () => {
      notifications.sendMatch.mockResolvedValue(true);

      await expect(subjectUnderTest.process(job(JobNameEnum.VACANCY_MATCHED, { vacancy_match_id: 31 }))).resolves.toBe(true);
      expect(notifications.sendMatch).toHaveBeenCalledWith(31);
    });

    it('sends the card of a vacancy with no description', async () => {
      notifications.sendUnread.mockResolvedValue(true);

      await expect(subjectUnderTest.process(job(JobNameEnum.VACANCY_UNREAD, { vacancy_id: 7 }))).resolves.toBe(true);
      expect(notifications.sendUnread).toHaveBeenCalledWith(7);
    });

    it('sends the closed, changed and stopped source notices', async () => {
      await subjectUnderTest.process(job(JobNameEnum.VACANCY_CLOSED, { vacancy_id: 7 }));
      await subjectUnderTest.process(job(JobNameEnum.VACANCY_CHANGED, { vacancy_id: 8 }));
      await subjectUnderTest.process(job(JobNameEnum.SOURCE_BLOCKED, { source_id: 1 }));

      expect(notifications.sendClosed).toHaveBeenCalledWith(7);
      expect(notifications.sendChanged).toHaveBeenCalledWith(8);
      expect(notifications.sendSourceBlocked).toHaveBeenCalledWith(1);
    });

    it('ticks the latest choice under the messages of a vacancy', async () => {
      notifications.syncActions.mockResolvedValue(1);

      await expect(subjectUnderTest.process(job(JobNameEnum.VACANCY_ACTION_SYNC, { vacancy_id: 7 }))).resolves.toBe(1);
      expect(notifications.syncActions).toHaveBeenCalledWith(7);
    });

    it('sends the notice of a mailbox that refused the password', async () => {
      notifications.sendJobMailDisabled.mockResolvedValue(true);

      await expect(subjectUnderTest.process(job(JobNameEnum.JOB_MAIL_DISABLED))).resolves.toBe(true);
      expect(notifications.sendJobMailDisabled).toHaveBeenCalledTimes(1);
    });

    it('sends the notice of a reply with the data of its job', async () => {
      const reply = { job_mail_message_id: 90, kind: 'received', status: 'responded', company: 'Northwind', summary: 'Received' };

      notifications.sendMailReply.mockResolvedValue(true);

      await expect(subjectUnderTest.process(job(JobNameEnum.MAIL_REPLY, reply))).resolves.toBe(true);
      expect(notifications.sendMailReply).toHaveBeenCalledWith(reply);
    });

    it('sends the summary of reading the mailbox again', async () => {
      notifications.sendMailReplaySummary.mockResolvedValue(true);

      await expect(subjectUnderTest.process(job(JobNameEnum.MAIL_REPLAY_SUMMARY, { replies: 2, events: 1, unmatched: 1 }))).resolves.toBe(
        true
      );
      expect(notifications.sendMailReplaySummary).toHaveBeenCalledWith({ replies: 2, events: 1, unmatched: 1 });
    });

    it('sends a company board card', async () => {
      notifications.sendSourceCandidate.mockResolvedValue(true);

      await expect(subjectUnderTest.process(job(JobNameEnum.SOURCE_CANDIDATE, { source_candidate_id: 5 }))).resolves.toBe(true);
      expect(notifications.sendSourceCandidate).toHaveBeenCalledWith(5);
    });

    it('sweeps the pending cards', async () => {
      notifications.queuePending.mockResolvedValue(2);

      await expect(subjectUnderTest.process(job(JobNameEnum.NOTIFY_PENDING))).resolves.toBe(2);
    });

    it('refuses an unknown job for good', async () => {
      await expect(subjectUnderTest.process(job(JobNameEnum.SCAN_SOURCE))).rejects.toThrow(UnrecoverableError);
    });

    it.each([400, 401, 403, 404])('stops the retries when Telegram answers %i', async code => {
      notifications.sendMatch.mockRejectedValue(telegramError(code));

      await expect(subjectUnderTest.process(job(JobNameEnum.VACANCY_MATCHED, { vacancy_match_id: 31 }))).rejects.toMatchObject({
        name: 'UnrecoverableError',
        message: `TELEGRAM_REFUSED: ${code} Bad Request: chat not found`
      });
    });

    it('retries when Telegram is rate limiting or down', async () => {
      const error = telegramError(429);

      notifications.sendMatch.mockRejectedValue(error);

      await expect(subjectUnderTest.process(job(JobNameEnum.VACANCY_MATCHED, { vacancy_match_id: 31 }))).rejects.toBe(error);
    });

    it('stops the retries when Telegram is not configured', async () => {
      notifications.sendMatch.mockRejectedValue(new Error('TELEGRAM_NOT_CONFIGURED: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are not set'));

      await expect(subjectUnderTest.process(job(JobNameEnum.VACANCY_MATCHED, { vacancy_match_id: 31 }))).rejects.toThrow(
        UnrecoverableError
      );
    });

    it('retries a network failure', async () => {
      notifications.sendClosed.mockRejectedValue(new Error('ECONNRESET'));

      await expect(subjectUnderTest.process(job(JobNameEnum.VACANCY_CLOSED, { vacancy_id: 7 }))).rejects.not.toBeInstanceOf(
        UnrecoverableError
      );
    });
  });

  it('onFailed warns about a retry', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    subjectUnderTest.onFailed(job(JobNameEnum.VACANCY_MATCHED), new Error('timeout'));

    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ message: 'Job will be retried', reason: 'timeout' }));
  });

  it('onCompleted logs the job at debug level, its fields come from the context of the job', () => {
    const debug = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);

    subjectUnderTest.onCompleted(job(JobNameEnum.VACANCY_MATCHED));

    expect(debug).toHaveBeenCalledWith('Notify job completed');
  });
  describe('the error a failed job keeps', () => {
    it('is one line — name and message — for an error with a code in production', async () => {
      env.NODE_ENV = 'production';
      notifications.sendMatch.mockRejectedValue(new Error('TELEGRAM_NOT_CONFIGURED: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are not set'));

      await expect(subjectUnderTest.process(job(JobNameEnum.VACANCY_MATCHED, { vacancy_match_id: 31 }))).rejects.toMatchObject({
        stack: 'UnrecoverableError: TELEGRAM_NOT_CONFIGURED: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are not set'
      });
    });

    it('keeps the whole stack of an error with a code in development', async () => {
      notifications.sendMatch.mockRejectedValue(new Error('TELEGRAM_NOT_CONFIGURED: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are not set'));

      const error = (await subjectUnderTest
        .process(job(JobNameEnum.VACANCY_MATCHED, { vacancy_match_id: 31 }))
        .catch((thrown: unknown) => thrown)) as Error;

      expect(error.stack?.split('\n').length).toBeGreaterThan(1);
    });

    it('keeps the whole stack of an error of the runtime in production', async () => {
      env.NODE_ENV = 'production';
      notifications.sendMatch.mockRejectedValue(new TypeError("Cannot read properties of undefined (reading 'id')"));

      const error = (await subjectUnderTest
        .process(job(JobNameEnum.VACANCY_MATCHED, { vacancy_match_id: 31 }))
        .catch((thrown: unknown) => thrown)) as Error;

      expect(error.stack?.split('\n').length).toBeGreaterThan(1);
    });
  });
});
