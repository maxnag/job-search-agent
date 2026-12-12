import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import type { Worker } from 'bullmq';

/**
 * A BullMQ worker with no job running: pausing and closing it end at once — what a consumer of a test meets when its
 * module closes
 *
 * @param {Partial<Worker>} [overrides]
 *
 * @returns {DeepMocked<Worker>}
 */
export function createWorkerMock(overrides: Partial<Worker> = {}): DeepMocked<Worker> {
  const worker = createMock<Worker>(overrides);

  worker.pause.mockResolvedValue(undefined);
  worker.close.mockResolvedValue(undefined);

  return worker;
}
