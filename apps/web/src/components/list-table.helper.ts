import type { DataTableSortStatus } from 'mantine-datatable';

import { LIST_PAGE_SIZES, SortOrderEnum } from '@job-agent/shared';

/**
 * The page of a list as the API gives it
 */
interface IListPage {
  /**
   * Records the filters select, on every page
   *
   * @var {number}
   */
  readonly total: number;

  /**
   * Number of the page
   *
   * @var {number}
   */
  readonly page: number;

  /**
   * Records on a page
   *
   * @var {number}
   */
  readonly pageSize: number;
}

/**
 * The part of the query of a list a table changes: the page, its size and the order
 */
interface IListTableSearch {
  /**
   * Column the list is sorted by
   *
   * @var {string}
   */
  readonly sort: string;

  /**
   * Direction of the order
   *
   * @var {SortOrderEnum}
   */
  readonly order: SortOrderEnum;

  /**
   * Number of the page
   *
   * @var {number}
   */
  readonly page: number;

  /**
   * Records on a page
   *
   * @var {number}
   */
  readonly pageSize: number;
}

/**
 * What a table of a paged list is made of
 *
 * @template TSearch
 */
interface IListTableOptions<TSearch extends IListTableSearch> {
  /**
   * The page shown
   *
   * @var {IListPage}
   */
  readonly list: IListPage;

  /**
   * The query of the page shown
   *
   * @var {TSearch}
   */
  readonly search: TSearch;

  /**
   * Columns the API sorts by — a header of another column changes nothing
   *
   * @var {ReadonlySet<string>}
   */
  readonly sortable: ReadonlySet<string>;

  /**
   * Open the list with its page, size or order changed
   *
   * @var {(changes: Partial<TSearch>) => void}
   */
  readonly onChange: (changes: Partial<TSearch>) => void;

  /**
   * Texts of the table of the section: `empty`, `perPage`, `pagination`
   *
   * @var {(key: 'empty' | 'perPage' | 'pagination', values?: Record<string, number>) => string}
   */
  readonly t: (key: 'empty' | 'perPage' | 'pagination', values?: Record<string, number>) => string;
}

/**
 * The settings every table of a paged list shares: the frame, the pages and the order, each change sent through the
 * address. A table adds its records, their id and its columns
 *
 * @param {IListTableOptions<TSearch>} options
 *
 * @template TRow
 * @template TSearch
 *
 * @returns {object}
 */
export function listTableProps<TRow, TSearch extends IListTableSearch>({
  list,
  search,
  sortable,
  onChange,
  t
}: IListTableOptions<TSearch>) {
  const sortStatus: DataTableSortStatus<TRow> = {
    columnAccessor: search.sort,
    direction: search.order === SortOrderEnum.ASC ? 'asc' : 'desc'
  };

  /** TypeScript cannot tell a generic query has `page`, `pageSize`, `sort` and `order`; the constraint guarantees it */
  return {
    withTableBorder: true,
    borderRadius: 'sm',
    striped: true,
    highlightOnHover: true,
    minHeight: 180,
    noRecordsText: t('empty'),
    totalRecords: list.total,
    recordsPerPage: list.pageSize,
    page: list.page,
    onPageChange: (page: number) => onChange({ page } as Partial<TSearch>),
    recordsPerPageOptions: [...LIST_PAGE_SIZES],
    onRecordsPerPageChange: (pageSize: number) => onChange({ pageSize } as Partial<TSearch>),
    recordsPerPageLabel: t('perPage'),
    paginationText: ({ from, to, totalRecords }: { from: number; to: number; totalRecords: number }) =>
      t('pagination', { from, to, total: totalRecords }),
    sortStatus,
    onSortStatusChange: (status: DataTableSortStatus<TRow>) => {
      if (sortable.has(String(status.columnAccessor))) {
        onChange({
          sort: status.columnAccessor,
          order: status.direction === 'asc' ? SortOrderEnum.ASC : SortOrderEnum.DESC
        } as Partial<TSearch>);
      }
    }
  };
}
