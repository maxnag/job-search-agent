'use client';

import { Badge } from '@mantine/core';
import { useTranslations } from 'next-intl';

import { SourceStatusEnum } from '@job-agent/shared';

/**
 * Colour of each status of a source
 *
 * @type {Readonly<Record<SourceStatusEnum, string>>}
 */
const STATUS_COLORS: Readonly<Record<SourceStatusEnum, string>> = {
  [SourceStatusEnum.OK]: 'teal',
  [SourceStatusEnum.BLOCKED]: 'red',
  [SourceStatusEnum.BLOCKED_BY_ROBOTS]: 'orange'
};

/**
 * Props of the badge
 */
interface ISourceStatusBadgeProps {
  /**
   * Status set by the crawler
   *
   * @var {SourceStatusEnum}
   */
  readonly status: SourceStatusEnum;
}

/**
 * The status of a source in its colour
 *
 * @param {ISourceStatusBadgeProps} props
 *
 * @returns {React.JSX.Element}
 */
export function SourceStatusBadge({ status }: Readonly<ISourceStatusBadgeProps>): React.JSX.Element {
  const tEnums = useTranslations('enums');

  return (
    <Badge color={STATUS_COLORS[status]} variant="light" size="sm" tt="none">
      {tEnums(`sourceStatus.${status}`)}
    </Badge>
  );
}
