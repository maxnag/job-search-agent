import type { SourceFetchModeEnum } from '@job-agent/shared';

import type { IListingReader } from '../interfaces/listing-reader.interface.js';

/**
 * Picks the listing reader of a source by its `source_fetch_mode`
 */
export class ListingReaderRegistry {
  /**
   * Reader of every registered mode
   *
   * @var {ReadonlyMap<SourceFetchModeEnum, IListingReader>}
   */
  private readonly readers: ReadonlyMap<SourceFetchModeEnum, IListingReader>;

  /**
   * @param {readonly IListingReader[]} readers
   *
   * @throws {Error} `LISTING_READER_DUPLICATE` if two readers claim one mode
   */
  constructor(readers: readonly IListingReader[]) {
    const byMode = new Map<SourceFetchModeEnum, IListingReader>();

    for (const reader of readers) {
      for (const mode of reader.modes) {
        const owner = byMode.get(mode);

        if (owner) {
          throw new Error(`LISTING_READER_DUPLICATE: ${mode} is read by both ${owner.constructor.name} and ${reader.constructor.name}`);
        }

        byMode.set(mode, reader);
      }
    }

    this.readers = byMode;
  }

  /**
   * Reader of a mode
   *
   * @param {SourceFetchModeEnum} mode
   *
   * @throws {Error} `LISTING_MODE_UNSUPPORTED` if no reader reads the mode
   *
   * @returns {IListingReader}
   */
  findOne(mode: SourceFetchModeEnum): IListingReader {
    const reader = this.readers.get(mode);

    if (!reader) {
      throw new Error(`LISTING_MODE_UNSUPPORTED: "${mode}" — supported: ${[...this.readers.keys()].join(', ')}`);
    }

    return reader;
  }
}
