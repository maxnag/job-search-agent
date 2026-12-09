import { ColorSchemeScript, mantineHtmlProps } from '@mantine/core';
import '@mantine/core/styles.css';
import '@mantine/dates/styles.css';
import 'mantine-datatable/styles.css';
import type { Metadata } from 'next';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { UIColorSchemeEnum } from '@job-agent/shared';

import { APIStatus, APIStatusFallback } from '@/components/a-p-i-status';
import { AppLayout } from '@/components/app-layout';
import { LiveUpdates } from '@/components/live-updates';
import { NAVBAR_COLLAPSED_COOKIE, parseNavbarCollapsed } from '@/components/navbar.cookie';
import { RequestIdProvider } from '@/components/request-id-context';
import { ThemeProvider } from '@/components/theme-provider';
import { UnmatchedMailBadge } from '@/components/unmatched-mail-badge';
import { routing } from '@/i18n/routing';
import { uiStateAPI } from '@/server/api/ui-state.a-p-i';
import { isPhone } from '@/server/device';
import { currentRequestId } from '@/server/request-id';

/**
 * Both languages are known in advance — Next builds a variant of the frame for each
 *
 * @returns {{ locale: string }[]}
 */
export function generateStaticParams(): { locale: string }[] {
  return routing.locales.map(locale => ({ locale }));
}

/**
 * Title of the browser tab in the language of the page: a page names itself, the template adds the application;
 * a page without a title of its own gets the application name alone
 *
 * @returns {Promise<Metadata>}
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('app');

  return { title: { template: `%s · ${t('title')}`, default: t('title') } };
}

/**
 * Root layout: the `<html>` of every page in its language, the theme, the dictionary for client components and the
 * frame. The color scheme the web remembers is read before the frame — known later, the page would flash; nothing
 * remembered or the API down gives `auto`. The API state streams in later through Suspense
 *
 * @param {LayoutProps<'/[locale]'>} props
 *
 * @returns {Promise<React.JSX.Element>}
 */
export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>): Promise<React.JSX.Element> {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  const [phone, jar, state, requestId] = await Promise.all([isPhone(), cookies(), uiStateAPI.find(), currentRequestId()]);
  const colorScheme = state.color_scheme;
  const navbarCollapsed = !phone && parseNavbarCollapsed(jar.get(NAVBAR_COLLAPSED_COOKIE)?.value);

  return (
    <html
      lang={locale}
      {...mantineHtmlProps}
      data-mantine-color-scheme={colorScheme === UIColorSchemeEnum.AUTO ? UIColorSchemeEnum.LIGHT : colorScheme}>
      <head>
        <ColorSchemeScript defaultColorScheme={colorScheme} />
      </head>
      <body>
        <ThemeProvider colorScheme={colorScheme} locale={locale}>
          <NextIntlClientProvider>
            <RequestIdProvider requestId={requestId}>
              <LiveUpdates />
              <AppLayout
                phone={phone}
                navbarCollapsed={navbarCollapsed}
                applicationsBadge={
                  <Suspense fallback={null}>
                    <UnmatchedMailBadge />
                  </Suspense>
                }
                apiStatus={
                  <Suspense fallback={<APIStatusFallback compact={phone} />}>
                    <APIStatus compact={phone} />
                  </Suspense>
                }>
                {children}
              </AppLayout>
            </RequestIdProvider>
          </NextIntlClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
