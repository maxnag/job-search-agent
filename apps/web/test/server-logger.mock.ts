import type { Logger } from 'pino';
import { vi } from 'vitest';

/**
 * Request id every spec runs under: the request id of the server, replaced for the specs
 *
 * @type {string}
 */
export const TEST_REQUEST_ID = '0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d';

/**
 * The logger of the server as the specs see it: each level a mock, nothing written
 *
 * @type {Record<'debug' | 'info' | 'warn' | 'error', ReturnType<typeof vi.fn>>}
 */
export const testLogger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };

/**
 * `serverLogger` of the specs: the one mock logger, whatever the context
 *
 * @type {ReturnType<typeof vi.fn>}
 */
export const serverLogger = vi.fn(async (_context: string): Promise<Logger> => Promise.resolve(testLogger as unknown as Logger));

/**
 * `requestLogger` of the specs: the one mock logger, the context and the request id kept in its calls
 *
 * @type {ReturnType<typeof vi.fn>}
 */
export const requestLogger = vi.fn((_context: string, _requestId: string): Logger => testLogger as unknown as Logger);

/**
 * `currentRequestId` of the specs: one fixed request id
 *
 * @returns {Promise<string>}
 */
export async function currentRequestId(): Promise<string> {
  return Promise.resolve(TEST_REQUEST_ID);
}
