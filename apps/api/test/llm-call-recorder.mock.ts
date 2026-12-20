import { type DeepMocked, createMock } from '@golevelup/ts-vitest';

import type { LLMCallRecorderService } from '../src/modules/llm/services/l-l-m-call-recorder.service.js';

/**
 * A recorder that runs the call and stores nothing
 *
 * @param {(usage: unknown) => void} [report] Gets the tokens the adapter reports
 *
 * @returns {DeepMocked<LLMCallRecorderService>}
 */
export function createLLMCallRecorderMock(report: (usage: unknown) => void = () => undefined): DeepMocked<LLMCallRecorderService> {
  const recorder = createMock<LLMCallRecorderService>();

  recorder.measure.mockImplementation(async (_target, run) => run(report));

  return recorder;
}
