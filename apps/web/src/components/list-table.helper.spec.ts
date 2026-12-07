import { describe, expect, it, vi } from 'vitest';

import { SortOrderEnum } from '@job-agent/shared';

import { listTableProps } from './list-table.helper';

const t = (key: string, values?: Record<string, number>): string => (values ? `${key} ${JSON.stringify(values)}` : key);

/**
 * The settings of a table on the second page of 30 records, 10 on a page, sorted by name A to Z
 *
 * @param {(changes: object) => void} onChange
 *
 * @returns {object}
 */
function propsOf(onChange: (changes: object) => void) {
  return listTableProps<{ readonly name: string }, { sort: string; order: SortOrderEnum; page: number; pageSize: number }>({
    list: { total: 30, page: 2, pageSize: 10 },
    search: { sort: 'name', order: SortOrderEnum.ASC, page: 2, pageSize: 10 },
    sortable: new Set(['name']),
    onChange,
    t
  });
}

describe('listTableProps', () => {
  it('shows the page of the list, its order and the texts of the section', () => {
    const props = propsOf(vi.fn());

    expect(props).toMatchObject({
      totalRecords: 30,
      page: 2,
      recordsPerPage: 10,
      recordsPerPageOptions: [10, 25, 50, 100],
      noRecordsText: 'empty',
      recordsPerPageLabel: 'perPage',
      sortStatus: { columnAccessor: 'name', direction: 'asc' }
    });
    expect(props.paginationText({ from: 11, to: 20, totalRecords: 30 })).toBe('pagination {"from":11,"to":20,"total":30}');
  });

  it('sends the page, its size and the order through the address', () => {
    const onChange = vi.fn();
    const props = propsOf(onChange);

    props.onPageChange(3);
    props.onRecordsPerPageChange(50);
    props.onSortStatusChange({ columnAccessor: 'name', direction: 'desc' });

    expect(onChange.mock.calls).toEqual([[{ page: 3 }], [{ pageSize: 50 }], [{ sort: 'name', order: 'desc' }]]);
  });

  it('changes nothing for a header of a column the API does not sort by', () => {
    const onChange = vi.fn();

    propsOf(onChange).onSortStatusChange({ columnAccessor: 'countries', direction: 'asc' });

    expect(onChange).not.toHaveBeenCalled();
  });
});
