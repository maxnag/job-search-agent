import type { ATSKindEnum } from '@job-agent/shared';

import { COMEET_ADDRESSES } from '../clients/comeet.client.js';
import { GREENHOUSE_ADDRESSES } from '../clients/greenhouse.client.js';
import { LEVER_ADDRESSES } from '../clients/lever.client.js';
import type { IATSAddresses } from '../interfaces/a-t-s-addresses.interface.js';
import type { IATSBoard } from '../interfaces/a-t-s-board.interface.js';

/**
 * Where each supported system is on the web — a new system adds its addresses next to its client and here
 *
 * @type {readonly IATSAddresses[]}
 */
export const ATS_ADDRESSES: readonly IATSAddresses[] = [COMEET_ADDRESSES, GREENHOUSE_ADDRESSES, LEVER_ADDRESSES];

/**
 * The addresses of a system
 *
 * @param {ATSKindEnum} kind
 *
 * @throws {Error} `ATS_KIND_UNSUPPORTED` for a system with no addresses
 *
 * @returns {IATSAddresses}
 */
export function atsAddresses(kind: ATSKindEnum): IATSAddresses {
  const addresses = ATS_ADDRESSES.find(candidate => candidate.kind === kind);

  if (!addresses) {
    throw new Error(`ATS_KIND_UNSUPPORTED: "${kind}" has no addresses`);
  }

  return addresses;
}

/**
 * The non-empty segments of the path of a link
 *
 * @param {URL} url
 *
 * @returns {string[]}
 */
export function pathSegments(url: URL): string[] {
  return url.pathname.split('/').filter(segment => segment !== '');
}

/**
 * The board a link leads to — a board, a job page or an embedded board of a supported system, over https
 *
 * @param {string} url
 *
 * @returns {IATSBoard | undefined}
 */
export function parseATSBoard(url: string): IATSBoard | undefined {
  const parsed = URL.parse(url);

  if (!parsed || parsed.protocol !== 'https:') {
    return undefined;
  }

  const host = parsed.hostname.toLowerCase();

  return ATS_ADDRESSES.find(addresses => addresses.hosts.has(host))?.parseBoard(parsed, pathSegments(parsed));
}

/**
 * What tells a board apart from the others: its system and its name — a Comeet board by its company uid alone
 *
 * @param {IATSBoard} board
 *
 * @returns {string}
 */
export function boardIdentity(board: IATSBoard): string {
  return `${board.kind}:${atsAddresses(board.kind).boardName(board.board)}`;
}

/**
 * Link to a board
 *
 * @param {IATSBoard} board
 *
 * @returns {string}
 */
export function boardURL(board: IATSBoard): string {
  return atsAddresses(board.kind).boardURL(board.board);
}
