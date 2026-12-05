'use client';

import { type MantineColorScheme, MantineProvider } from '@mantine/core';
import { DatesProvider } from '@mantine/dates';
import 'dayjs/locale/uk';
import { useState } from 'react';

import { theme } from '@/theme';

import { rememberedColorSchemeManager } from './remembered-color-scheme-manager';

/**
 * Props of the theme provider
 */
interface IThemeProviderProps {
  /**
   * The theme the layout read from the state of the web
   *
   * @var {MantineColorScheme}
   */
  readonly colorScheme: MantineColorScheme;

  /**
   * Language of the address — the dates speak it
   *
   * @var {string}
   */
  readonly locale: string;

  /**
   * The page
   *
   * @var {React.ReactNode}
   */
  readonly children: React.ReactNode;
}

/**
 * Mantine with the theme remembered by the API, and its dates in the language of the address, weeks from Monday. A client
 * component: the manager is a set of functions, and a server component cannot hand functions to a client one
 *
 * @param {IThemeProviderProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ThemeProvider({ colorScheme, locale, children }: Readonly<IThemeProviderProps>): React.JSX.Element {
  const [manager] = useState(() => rememberedColorSchemeManager(colorScheme));

  return (
    <MantineProvider theme={theme} defaultColorScheme={colorScheme} colorSchemeManager={manager}>
      <DatesProvider settings={{ locale, firstDayOfWeek: 1 }}>{children}</DatesProvider>
    </MantineProvider>
  );
}
