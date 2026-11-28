import { TableSkeleton } from '@/components/table-skeleton';

/**
 * Shown while the list of companies loads. It lives in the route group of the list, not above the company page: a
 * loading boundary sends the page before the company page can answer 404
 *
 * @returns {React.JSX.Element}
 */
export default function Loading(): React.JSX.Element {
  return <TableSkeleton />;
}
