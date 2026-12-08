'use client';

import { Code, Text } from '@mantine/core';
import { useTranslations } from 'next-intl';

/**
 * Props of the reference
 */
interface IErrorReferenceProps {
  /**
   * Request id of the failed request — nothing is shown without one
   *
   * @var {string | null | undefined}
   */
  readonly requestId?: string | null;
}

/**
 * The request id of a failure, under its message: the owner copies it into Grafana to find every line of the request.
 * A span shown as a line of its own — it stands inside the paragraph of a field error too
 *
 * @param {IErrorReferenceProps} props
 *
 * @returns {React.JSX.Element | null}
 */
export function ErrorReference({ requestId }: IErrorReferenceProps): React.JSX.Element | null {
  const t = useTranslations('errors');

  if (!requestId) {
    return null;
  }

  return (
    <Text component="span" display="block" size="xs" c="dimmed" mt={4}>
      {t('requestId')} <Code>{requestId}</Code>
    </Text>
  );
}
