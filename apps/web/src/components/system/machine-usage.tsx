import { Group, Progress, Stack, Text } from '@mantine/core';
import { getFormatter, getTranslations } from 'next-intl/server';

import type { SystemType } from '@/server/schemas/system.schema';

/**
 * Bytes in a gigabyte as the memory of a computer is counted
 *
 * @type {number}
 */
const GIGABYTE = 2 ** 30;

/**
 * Taken shares in percent from which a bar warns and alarms
 *
 * @type {Readonly<{ warning: number, alarm: number }>}
 */
const LIMITS = { warning: 80, alarm: 90 } as const;

/**
 * Multiplier of a share into percent
 *
 * @type {number}
 */
const PERCENT = 100;

/**
 * Colour of a bar by the taken share
 *
 * @param {number} percent
 *
 * @returns {string}
 */
function colorOf(percent: number): string {
  if (percent >= LIMITS.alarm) {
    return 'red';
  }

  return percent >= LIMITS.warning ? 'yellow' : 'teal';
}

/**
 * Props of a machine
 */
interface IMachineUsageProps {
  /**
   * Memory and disk
   *
   * @var {SystemType['mac']}
   */
  readonly machine: SystemType['mac'];
}

/**
 * The taken memory and disk of a machine, in gigabytes and as a bar
 *
 * @param {IMachineUsageProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export async function MachineUsage({ machine }: Readonly<IMachineUsageProps>): Promise<React.JSX.Element> {
  const [t, format] = await Promise.all([getTranslations('system'), getFormatter()]);
  const gigabytes = (bytes: number): string =>
    format.number(bytes / GIGABYTE, { style: 'unit', unit: 'gigabyte', maximumFractionDigits: 1 });

  return (
    <Stack gap="sm">
      {(['memory', 'disk'] as const).map(part => {
        const usage = machine[part];
        const percent = usage === null ? 0 : (usage.usedBytes / usage.totalBytes) * PERCENT;

        return (
          <Stack key={part} gap={4}>
            <Group justify="space-between">
              <Text size="sm">{t(part)}</Text>
              <Text size="sm" c="dimmed">
                {usage === null ? t('unknown') : t('usage', { used: gigabytes(usage.usedBytes), total: gigabytes(usage.totalBytes) })}
              </Text>
            </Group>
            <Progress value={percent} color={colorOf(percent)} aria-label={t(part)} />
          </Stack>
        );
      })}
    </Stack>
  );
}
