import { TableSkeleton } from '@/components/table-skeleton';

/**
 * Shown while the section resumes loads
 *
 * @returns {React.JSX.Element}
 */
export default function Loading(): React.JSX.Element {
  return <TableSkeleton />;
}
