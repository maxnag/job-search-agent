import { Skeleton, Stack } from '@mantine/core';

/**
 * Rows a skeleton table shows
 *
 * @type {number}
 */
const ROWS = 8;

/**
 * Gray bars in the shape of a table, shown while a table streams in
 *
 * @returns {React.JSX.Element}
 */
export function TableSkeleton(): React.JSX.Element {
  return (
    <Stack gap="xs">
      <Skeleton height={36} radius="sm" />
      {Array.from({ length: ROWS }, (_, row) => (
        <Skeleton key={row} height={28} radius="sm" />
      ))}
    </Stack>
  );
}
