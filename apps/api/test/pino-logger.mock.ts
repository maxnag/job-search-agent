import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import type { PinoLogger } from 'nestjs-pino';

/**
 * A `PinoLogger` whose logging context runs the code it is given at once, so a consumer runs its job in a unit test
 *
 * @returns {DeepMocked<PinoLogger>}
 */
export function createPinoLoggerMock(): DeepMocked<PinoLogger> {
  const pinoLogger = createMock<PinoLogger>();

  pinoLogger.runInContext.mockImplementation(run => run());

  return pinoLogger;
}
