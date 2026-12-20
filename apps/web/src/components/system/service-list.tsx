import { Badge, Group, Stack, Text } from '@mantine/core';
import { getTranslations } from 'next-intl/server';

import { SystemServiceStateEnum } from '@job-agent/shared';

import { formatUptime } from '@/components/uptime.helper';
import type { SystemType } from '@/server/schemas/system.schema';

import { LLMModels } from './llm-models';

/**
 * Colour of each state
 *
 * @type {Readonly<Record<SystemServiceStateEnum, string>>}
 */
const COLORS: Readonly<Record<SystemServiceStateEnum, string>> = {
  [SystemServiceStateEnum.UP]: 'teal',
  [SystemServiceStateEnum.DOWN]: 'red',
  [SystemServiceStateEnum.OFF]: 'gray'
};

/**
 * Props of the list of services
 */
interface IServiceListProps {
  /**
   * State of the agent
   *
   * @var {SystemType}
   */
  readonly system: SystemType;
}

/**
 * Every service with its state in words, the version and the uptime of the API, the models of the LLM
 *
 * @param {IServiceListProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export async function ServiceList({ system }: Readonly<IServiceListProps>): Promise<React.JSX.Element> {
  const t = await getTranslations('system');

  return (
    <Stack gap="xs">
      <Group gap="xs">
        {system.services.map(({ service, state }) => (
          <Badge key={service} color={COLORS[state]} variant="light" size="lg" tt="none">
            {t(`services.${service}`)}: {t(`states.${state}`)}
          </Badge>
        ))}
      </Group>
      <Text size="sm" c="dimmed">
        {t('version', { version: system.version, uptime: formatUptime(system.uptimeSeconds) })}
      </Text>
      <LLMModels provider={system.llmProvider} models={system.llmModels} />
    </Stack>
  );
}
