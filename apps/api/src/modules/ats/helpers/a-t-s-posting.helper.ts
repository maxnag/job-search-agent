import type { IATSPosting } from '../interfaces/a-t-s-posting.interface.js';
import { atsAddresses, parseATSBoard, pathSegments } from './a-t-s-board.helper.js';
import { isPostingId } from './a-t-s-name.helper.js';

/**
 * The position a link leads to: its board, with the region of the host, and its id
 *
 * @param {string} url
 *
 * @returns {IATSPosting | undefined}
 */
export function parseATSPosting(url: string): IATSPosting | undefined {
  const board = parseATSBoard(url);

  if (!board) {
    return undefined;
  }

  const parsed = new URL(url);
  const externalId = atsAddresses(board.kind).postingId(parsed, pathSegments(parsed));

  return externalId && isPostingId(externalId) ? { ...board, externalId } : undefined;
}
