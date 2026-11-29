import type { LookupAddress } from 'node:dns';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CrawlErrorCodeEnum } from '../enums/crawl-error-code.enum.js';
import { publicLookup } from './public-lookup.helper.js';

const dns = vi.hoisted(() => ({ lookup: vi.fn() }));

vi.mock('node:dns', () => ({ lookup: dns.lookup }));

/**
 * What the connection got from the lookup
 */
interface ILookupResult {
  /**
   * The error, if any
   *
   * @var {NodeJS.ErrnoException | null}
   */
  readonly error: NodeJS.ErrnoException | null;

  /**
   * The address or the addresses
   *
   * @var {string | LookupAddress[]}
   */
  readonly address: string | LookupAddress[];

  /**
   * The family of a single address
   *
   * @var {number | undefined}
   */
  readonly family?: number;
}

/**
 * Let the resolver answer a host with these addresses, or fail
 *
 * @param {LookupAddress[] | Error} answer
 *
 * @returns {void}
 */
function resolveTo(answer: LookupAddress[] | Error): void {
  dns.lookup.mockImplementation(
    (_host: string, _options: unknown, callback: (error: Error | null, addresses?: LookupAddress[]) => void) => {
      if (answer instanceof Error) {
        callback(answer);

        return;
      }

      callback(null, answer);
    }
  );
}

/**
 * Run the lookup as a connection does
 *
 * @param {boolean} all The connection asks for every address
 *
 * @returns {Promise<ILookupResult>}
 */
async function connectTo(all: boolean): Promise<ILookupResult> {
  return new Promise(resolve => {
    publicLookup('careers.example.com', { all }, (error, address, family) => {
      resolve({ error, address, family });
    });
  });
}

describe('publicLookup', () => {
  beforeEach(() => {
    dns.lookup.mockReset();
  });

  it('resolves every address of the host once and gives the connection the first one', async () => {
    resolveTo([
      { address: '93.184.216.34', family: 4 },
      { address: '2606:2800:220:1::1', family: 6 }
    ]);

    await expect(connectTo(false)).resolves.toEqual({ error: null, address: '93.184.216.34', family: 4 });
    expect(dns.lookup).toHaveBeenCalledWith('careers.example.com', { all: true }, expect.any(Function));
  });

  it('gives a connection that asks for every address all of them', async () => {
    const addresses = [
      { address: '93.184.216.34', family: 4 },
      { address: '2606:2800:220:1::1', family: 6 }
    ];

    resolveTo(addresses);

    await expect(connectTo(true)).resolves.toEqual({ error: null, address: addresses, family: undefined });
  });

  it.each([
    ['a loopback address', '127.0.0.1', 4],
    ['an address of the LAN', '10.0.0.5', 4],
    ['the cloud metadata endpoint', '169.254.169.254', 4],
    ['the IPv6 loopback', '::1', 6]
  ])('refuses a host that resolves to %s, even next to a public one', async (_case, address, family) => {
    resolveTo([
      { address: '93.184.216.34', family: 4 },
      { address, family }
    ]);

    const { error } = await connectTo(false);

    expect(error).toMatchObject({
      code: CrawlErrorCodeEnum.PRIVATE_ADDRESS,
      message: `PRIVATE_ADDRESS: careers.example.com resolves to ${address}`
    });
  });

  it('passes a failure of the resolver on', async () => {
    resolveTo(Object.assign(new Error('getaddrinfo ENOTFOUND careers.example.com'), { code: 'ENOTFOUND' }));

    await expect(connectTo(false)).resolves.toMatchObject({ error: { code: 'ENOTFOUND' } });
  });
});
