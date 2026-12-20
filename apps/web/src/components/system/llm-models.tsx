import { Stack, Text } from '@mantine/core';
import { getTranslations } from 'next-intl/server';

import type { SystemType } from '@/server/schemas/system.schema';

/**
 * Props of the models
 */
interface ILLMModelsProps {
  /**
   * Provider in use
   *
   * @var {SystemType['llmProvider']}
   */
  readonly provider: SystemType['llmProvider'];

  /**
   * Its models; null when they are not known
   *
   * @var {SystemType['llmModels']}
   */
  readonly models: SystemType['llmModels'];
}

/**
 * The provider of the LLM and its models: the one model of every step beside it, several each with its steps. A model
 * the provider does not have is red — every call of its steps fails
 *
 * @param {ILLMModelsProps} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export async function LLMModels({ provider, models }: Readonly<ILLMModelsProps>): Promise<React.JSX.Element> {
  const t = await getTranslations('system');
  const [only, ...others] = models ?? [];
  const withReason = (text: string, isMissing: boolean): string => (isMissing ? `${text} — ${t('modelMissing')}` : text);

  if (only !== undefined && others.length === 0) {
    return (
      <Text size="sm" c={only.isMissing ? 'red' : 'dimmed'}>
        {withReason(t('llmOneModel', { provider, model: only.model }), only.isMissing)}
      </Text>
    );
  }

  return (
    <Stack gap={2}>
      <Text size="sm" c="dimmed">
        {t('llm', { provider })}
      </Text>
      {(models ?? []).map(({ model, steps, isMissing }) => (
        <Text key={model} size="sm" pl="md" c={isMissing ? 'red' : 'dimmed'}>
          {withReason(t('llmModel', { model, steps: steps.map(step => t(`steps.${step}`)).join(', ') }), isMissing)}
        </Text>
      ))}
    </Stack>
  );
}
