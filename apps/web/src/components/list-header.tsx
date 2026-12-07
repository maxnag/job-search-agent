import { Stack, Text, Title } from '@mantine/core';

/**
 * Props of the header of a list
 */
interface IListHeaderProps {
  /**
   * Name of the section
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * The line under it — how many records the filters select
   *
   * @var {string}
   */
  readonly subtitle: string;
}

/**
 * The header of a section with a list: its name and, dimmed, the line under it
 *
 * @param {IListHeaderProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ListHeader({ title, subtitle }: Readonly<IListHeaderProps>): React.JSX.Element {
  return (
    <Stack gap={2}>
      <Title order={2}>{title}</Title>
      <Text c="dimmed" size="sm">
        {subtitle}
      </Text>
    </Stack>
  );
}
