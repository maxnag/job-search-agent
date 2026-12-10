import type { Logger } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';

/**
 * Log a failed attempt of a job, inside its context (`QueueWorkerHost.inJobContext`): a warning while retries remain,
 * an error with the stack once the job is given up
 *
 * @param {Logger} logger
 * @param {Job | undefined} job
 * @param {Error} error
 *
 * @returns {void}
 */
export function logJobFailure(logger: Logger, job: Job | undefined, error: Error): void {
  const attempts = job?.opts.attempts ?? 1;
  const givenUp = job === undefined || error instanceof UnrecoverableError || job.attemptsMade >= attempts;

  if (givenUp) {
    logger.error({ message: `Job failed: ${error.message}`, err: error });

    return;
  }

  logger.warn({ message: `Job will be retried: ${error.message}`, attempts });
}
