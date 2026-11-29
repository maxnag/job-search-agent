import type { IATSPosting } from '../interfaces/a-t-s-posting.interface.js';
import { ATS_ADDRESSES, atsAddresses, parseATSBoard, pathSegments } from './a-t-s-board.helper.js';
import { isPostingId } from './a-t-s-name.helper.js';

/**
 * The position a link leads to: its board and its id. A link of another region of the system is read as one of its
 * main hosts — the position is the same
 *
 * @param {string} url
 *
 * @returns {IATSPosting | undefined}
 */
export function parseATSPosting(url: string): IATSPosting | undefined {
  const parsed = URL.parse(url);

  if (!parsed) {
    return undefined;
  }

  const host = parsed.hostname.toLowerCase();
  const mainHost = ATS_ADDRESSES.map(addresses => addresses.regionHosts.get(host)).find(Boolean);

  if (mainHost) {
    parsed.hostname = mainHost;
  }

  const board = parseATSBoard(parsed.href);

  if (!board) {
    return undefined;
  }

  const externalId = atsAddresses(board.kind).postingId(parsed, pathSegments(parsed));

  return externalId && isPostingId(externalId) ? { ...board, externalId } : undefined;
}
