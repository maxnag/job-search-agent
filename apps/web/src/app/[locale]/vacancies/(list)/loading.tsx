import { TableSkeleton } from '@/components/table-skeleton';

/**
 * Shown while the list of vacancies loads. It lives in the route group of the list, not above the card: a loading
 * boundary sends the page before the card can answer 404
 *
 * @returns {React.JSX.Element}
 */
export default function Loading(): React.JSX.Element {
  return <TableSkeleton />;
}
