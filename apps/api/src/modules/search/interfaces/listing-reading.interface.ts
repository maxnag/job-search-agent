import type { IListedPosition } from './listed-position.interface.js';

/**
 * What the LLM read of a position at the listing step — kept for a duplicate, so the next scan takes it from the memory
 */
export type ListingReadingType = Pick<IListedPosition, 'title' | 'company' | 'country' | 'city' | 'workMode' | 'roleFamily' | 'level'>;
