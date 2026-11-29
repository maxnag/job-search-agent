import { type LookupAddress, lookup } from 'node:dns';
import type { LookupFunction } from 'node:net';

import { CrawlErrorCodeEnum } from '../enums/crawl-error-code.enum.js';
import { CrawlError } from '../errors/crawl.error.js';
import { isPublicAddress } from './public-address.helper.js';

/**
 * Resolve a host for a connection and refuse it when any of its addresses is private. The connection goes to the
 * address resolved here — a name that answers with a public address to a check and a private one a moment later
 * (DNS rebinding) never reaches the private one
 *
 * @type {LookupFunction}
 */
export const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) {
      callback(error, '');

      return;
    }

    const privateAddress = addresses.find(({ address }) => !isPublicAddress(address));

    if (privateAddress) {
      callback(new CrawlError(CrawlErrorCodeEnum.PRIVATE_ADDRESS, `${hostname} resolves to ${privateAddress.address}`), '');

      return;
    }

    if (options.all) {
      (callback as (error: null, addresses: LookupAddress[]) => void)(null, addresses);

      return;
    }

    const [first] = addresses;

    callback(null, first?.address ?? '', first?.family);
  });
};
