import { Badge } from '@mantine/core';
import { useTranslations } from 'next-intl';

import { ApplicationStatusEnum } from '@job-agent/shared';

/**
 * Colour of each status: on the way — blue, an interview — violet, an offer — green, the end — grey or red
 *
 * @type {Readonly<Record<ApplicationStatusEnum, string>>}
 */
export const APPLICATION_STATUS_COLORS: Readonly<Record<ApplicationStatusEnum, string>> = {
  [ApplicationStatusEnum.APPLIED]: 'blue',
  [ApplicationStatusEnum.RESPONDED]: 'cyan',
  [ApplicationStatusEnum.INTERVIEW]: 'violet',
  [ApplicationStatusEnum.OFFER]: 'green',
  [ApplicationStatusEnum.REJECTED]: 'red',
  [ApplicationStatusEnum.WITHDRAWN]: 'gray'
};

/**
 * Props of the badge of a status
 */
interface IApplicationStatusBadgeProps {
  /**
   * Status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;
}

/**
 * The status of an application as a coloured badge, in the language of the page
 *
 * @param {IApplicationStatusBadgeProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ApplicationStatusBadge({ status }: Readonly<IApplicationStatusBadgeProps>): React.JSX.Element {
  const t = useTranslations('enums.applicationStatus');

  return (
    <Badge color={APPLICATION_STATUS_COLORS[status]} variant="light" tt="none">
      {t(status)}
    </Badge>
  );
}
