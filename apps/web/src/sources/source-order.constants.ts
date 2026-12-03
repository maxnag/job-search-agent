import { SortOrderEnum, SourceSortEnum } from '@job-agent/shared';

/**
 * Order of the sources when the address names none: the newest first
 */
export const DEFAULT_SOURCE_ORDER = { sort: SourceSortEnum.ID, order: SortOrderEnum.DESC } as const;
