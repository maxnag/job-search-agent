import type { MantineColorScheme, MantineColorSchemeManager } from '@mantine/core';

import { UIColorSchemeEnum } from '@job-agent/shared';

import { rememberColorSchemeAction } from '@/ui-state/ui-state.actions';

/**
 * Color scheme manager of Mantine over the state of the web: it starts from the scheme the server read and sends every
 * change to the API, so the scheme is one on every device; a change not remembered only stays in this tab
 *
 * @param {MantineColorScheme} initial The scheme the server read
 *
 * @returns {MantineColorSchemeManager}
 */
export function rememberedColorSchemeManager(initial: MantineColorScheme): MantineColorSchemeManager {
  let current = initial;

  return {
    get: (): MantineColorScheme => current,
    set: (value: MantineColorScheme): void => {
      current = value;
      rememberColorSchemeAction(value as UIColorSchemeEnum).catch((error: unknown) => {
        console.warn({ message: 'Color scheme not remembered', reason: (error as Error).message });
      });
    },
    subscribe: (): void => undefined,
    unsubscribe: (): void => undefined,
    clear: (): void => {
      current = UIColorSchemeEnum.AUTO;
    }
  };
}
