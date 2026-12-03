import type { SortOrderEnum } from '@job-agent/shared';

/**
 * The order a list is asked in
 *
 * @template TSort
 */
export interface ISortRequest<TSort> {
  /**
   * Column to sort by
   *
   * @var {TSort}
   */
  readonly sort: TSort;

  /**
   * Direction of the sort
   *
   * @var {SortOrderEnum}
   */
  readonly order: SortOrderEnum;
}
