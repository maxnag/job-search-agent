import { createMock } from '@golevelup/ts-vitest';
import { describe, expect, it } from 'vitest';

import { SourceFetchModeEnum } from '@job-agent/shared';

import type { IListingReader } from '../interfaces/listing-reader.interface.js';
import { ListingReaderRegistry } from './listing-reader.registry.js';

/**
 * A reader of the given modes
 *
 * @param {...SourceFetchModeEnum} modes
 *
 * @returns {IListingReader}
 */
function readerOf(...modes: SourceFetchModeEnum[]): IListingReader {
  return createMock<IListingReader>({ modes, closesUnseen: true });
}

describe('ListingReaderRegistry', () => {
  it('finds the reader of each of its modes', () => {
    const page = readerOf(SourceFetchModeEnum.HTML, SourceFetchModeEnum.RENDERED);
    const feed = readerOf(SourceFetchModeEnum.FEED);
    const registry = new ListingReaderRegistry([page, feed]);

    expect(registry.findOne(SourceFetchModeEnum.HTML)).toBe(page);
    expect(registry.findOne(SourceFetchModeEnum.RENDERED)).toBe(page);
    expect(registry.findOne(SourceFetchModeEnum.FEED)).toBe(feed);
  });

  it('throws LISTING_MODE_UNSUPPORTED for a mode no reader reads, naming the ones it has', () => {
    const registry = new ListingReaderRegistry([readerOf(SourceFetchModeEnum.HTML, SourceFetchModeEnum.ATS)]);

    expect(() => registry.findOne(SourceFetchModeEnum.JOB_MAIL)).toThrow('LISTING_MODE_UNSUPPORTED: "job_mail" — supported: html, ats');
  });

  it('throws LISTING_READER_DUPLICATE when two readers claim one mode', () => {
    expect(() => new ListingReaderRegistry([readerOf(SourceFetchModeEnum.HTML), readerOf(SourceFetchModeEnum.HTML)])).toThrow(
      'LISTING_READER_DUPLICATE: html'
    );
  });
});
