import { Group, Paper, Stack, Text, Title } from '@mantine/core';

/**
 * Props of a block of a page
 */
interface ISectionProps {
  /**
   * Title
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * A remark under the title
   *
   * @var {string | undefined}
   */
  readonly hint?: string;

  /**
   * What stands at the end of the line of the title
   *
   * @var {React.ReactNode}
   */
  readonly aside?: React.ReactNode;

  /**
   * Content
   *
   * @var {React.ReactNode}
   */
  readonly children: React.ReactNode;
}

/**
 * A titled block of a page
 *
 * @param {ISectionProps} props
 *
 * @returns {React.JSX.Element}
 */
export function Section({ title, hint, aside, children }: Readonly<ISectionProps>): React.JSX.Element {
  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap="sm">
        <Group justify="space-between" wrap="wrap">
          <Title order={4}>{title}</Title>
          {aside}
        </Group>
        {hint !== undefined && (
          <Text size="sm" c="dimmed">
            {hint}
          </Text>
        )}
        {children}
      </Stack>
    </Paper>
  );
}
