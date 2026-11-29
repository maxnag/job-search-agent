import { ConsoleLogger } from '@nestjs/common';

/**
 * Logger of the specs: a failure a test provokes on purpose is told in one line — its message, never its stack. The
 * testing module of Nest logs through `ConsoleLogger`; the app logs through pino and keeps its stacks
 */
Object.defineProperty(ConsoleLogger.prototype, 'printStackTrace', { value: () => undefined });
