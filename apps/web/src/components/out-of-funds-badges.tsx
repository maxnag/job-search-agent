import { Badge } from '@mantine/core';

import { APIStatusTooltip } from '@/components/a-p-i-status-tooltip';

/**
 * One badge of a paid API out of funds, its texts ready
 */
interface IOutOfFundsBadge {
  /**
   * Key of the badge — the paid API
   *
   * @var {string}
   */
  readonly key: string;

  /**
   * Text of the badge
   *
   * @var {string}
   */
  readonly label: string;

  /**
   * Lines of its tooltip: why, since when and what to do
   *
   * @var {readonly string[]}
   */
  readonly lines: readonly string[];
}

/**
 * Props of the badges of the paid APIs out of funds
 */
interface IOutOfFundsBadgesProps {
  /**
   * The badges, one per paid API out of funds
   *
   * @var {readonly IOutOfFundsBadge[]}
   */
  readonly badges: readonly IOutOfFundsBadge[];
}

/**
 * A red badge per paid API of the agent that ran out of funds, its tooltip telling why and since when; nothing while
 * every one has money
 *
 * @param {IOutOfFundsBadgesProps} props
 *
 * @returns {React.JSX.Element}
 */
export function OutOfFundsBadges({ badges }: Readonly<IOutOfFundsBadgesProps>): React.JSX.Element {
  return (
    <>
      {badges.map(badge => (
        <APIStatusTooltip key={badge.key} lines={badge.lines}>
          <Badge color="red" variant="light">
            {badge.label}
          </Badge>
        </APIStatusTooltip>
      ))}
    </>
  );
}
