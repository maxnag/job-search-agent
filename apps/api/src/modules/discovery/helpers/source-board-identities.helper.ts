import { boardIdentity, parseATSBoard } from '../../ats/helpers/a-t-s-board.helper.js';
import type { SourceRowType } from '../../search/interfaces/source-row.interface.js';

/**
 * Identities of the boards that are sources already
 *
 * @param {readonly SourceRowType[]} sources
 *
 * @returns {ReadonlySet<string>}
 */
export function sourceBoardIdentities(sources: readonly SourceRowType[]): ReadonlySet<string> {
  return new Set(
    sources
      .map(source => parseATSBoard(source.source_url))
      .filter(board => board !== undefined)
      .map(board => boardIdentity(board))
  );
}
