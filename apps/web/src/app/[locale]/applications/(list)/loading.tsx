import { TableSkeleton } from '@/components/table-skeleton';

/**
 * Shown while the list of applications loads. It lives in the route group of the list, not above the application
 * page: a loading boundary sends the page before the application page can answer 404
 *
 * @returns {React.JSX.Element}
 */
export default function Loading(): React.JSX.Element {
  return <TableSkeleton />;
}
