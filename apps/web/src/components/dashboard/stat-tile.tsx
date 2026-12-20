import { Group, Paper, Stack, Text } from '@mantine/core';
import { IconArrowDownRight, IconArrowUpRight } from '@tabler/icons-react';

/**
 * Props of a tile
 */
interface IStatTileProps {
  /**
   * What it counts
   *
   * @var {string}
   */
  readonly label: string;

  /**
   * The count of the period
   *
   * @var {number}
   */
  readonly value: number;

  /**
   * The value as it is shown — a price, a size; the plain count unless given
   *
   * @var {string | undefined}
   */
  readonly text?: string;

  /**
   * A remark under the value
   *
   * @var {string | undefined}
   */
  readonly note?: string;

  /**
   * The count of the period before, none for a state that has no period
   *
   * @var {number | undefined}
   */
  readonly previous?: number;

  /**
   * A rise is bad news — refusals
   *
   * @var {boolean | undefined}
   */
  readonly riseIsBad?: boolean;
}

/**
 * A count of the period with its change against the period before: green when it went the good way, red otherwise
 *
 * @param {IStatTileProps} props
 *
 * @returns {React.JSX.Element}
 */
export function StatTile({ label, value, text, note, previous, riseIsBad = false }: Readonly<IStatTileProps>): React.JSX.Element {
  const change = previous === undefined ? 0 : value - previous;
  const good = riseIsBad ? change < 0 : change > 0;
  const Arrow = change > 0 ? IconArrowUpRight : IconArrowDownRight;

  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap={4}>
        <Text size="xs" c="dimmed" tt="uppercase" fw={700}>
          {label}
        </Text>
        <Group gap="xs" align="flex-end">
          <Text fz={28} fw={700} lh={1}>
            {text ?? value}
          </Text>
          {previous !== undefined && change !== 0 && (
            <Group gap={2} c={good ? 'teal' : 'red'}>
              <Text size="sm" fw={500}>
                {change > 0 ? `+${change}` : change}
              </Text>
              <Arrow size={16} stroke={1.5} />
            </Group>
          )}
        </Group>
        {note !== undefined && (
          <Text size="xs" c="dimmed">
            {note}
          </Text>
        )}
      </Stack>
    </Paper>
  );
}
