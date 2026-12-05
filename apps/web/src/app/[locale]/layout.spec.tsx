import { cookies, headers } from 'next/headers';
import { describe, expect, it, vi } from 'vitest';

import { UIColorSchemeEnum } from '@job-agent/shared';

import { uiStateAPI } from '@/server/api/ui-state.a-p-i';

import LocaleLayout, { generateMetadata, generateStaticParams } from './layout';

vi.mock('next-intl/server', () => import('../../../test/next-intl-server.mock'));
vi.mock('next/headers', () => ({ headers: vi.fn(), cookies: vi.fn() }));
vi.mock('@/server/api/ui-state.a-p-i', () => ({ uiStateAPI: { find: vi.fn() } }));

/**
 * A request from a browser with the cookies given, and the color scheme the web remembered
 *
 * @param {Record<string, string>} jar
 * @param {UIColorSchemeEnum} [colorScheme]
 *
 * @returns {void}
 */
function request(jar: Record<string, string>, colorScheme: UIColorSchemeEnum = UIColorSchemeEnum.AUTO): void {
  vi.mocked(headers).mockResolvedValue(new Headers({ 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }));
  vi.mocked(cookies).mockResolvedValue({ get: (name: string) => (name in jar ? { name, value: jar[name] } : undefined) } as never);
  vi.mocked(uiStateAPI.find).mockResolvedValue({ color_scheme: colorScheme, filters_open: {}, searches: {} });
}

/**
 * Props of the layout for a language of the address
 *
 * @param {string} locale
 *
 * @returns {LayoutProps<'/[locale]'>}
 */
function propsFor(locale: string): LayoutProps<'/[locale]'> {
  return { children: <p>page</p>, params: Promise.resolve({ locale }) };
}

describe('LocaleLayout', () => {
  it('builds a frame for each language in advance', () => {
    expect(generateStaticParams()).toEqual([{ locale: 'en' }, { locale: 'uk' }]);
  });

  it('names the tab after the page and the application, or the application alone', async () => {
    await expect(generateMetadata()).resolves.toEqual({
      title: { template: '%s · Job Search Agent', default: 'Job Search Agent' }
    });
  });

  it('marks the document with the language of the address', async () => {
    request({});

    const page = await LocaleLayout(propsFor('uk'));

    expect(page.type).toBe('html');
    expect((page.props as { lang: string }).lang).toBe('uk');
  });

  it.each([
    ['the light theme the web remembered', UIColorSchemeEnum.LIGHT, 'light'],
    ['the dark theme the web remembered', UIColorSchemeEnum.DARK, 'dark'],
    ['light until the script reads the system theme, with auto', UIColorSchemeEnum.AUTO, 'light']
  ])('marks the document with %s', async (_case, colorScheme, expected) => {
    request({ 'jsa-color-scheme': 'dark' }, colorScheme);

    const page = await LocaleLayout(propsFor('en'));

    expect((page.props as Record<string, unknown>)['data-mantine-color-scheme']).toBe(expected);
  });

  it('answers "not found" for a language it does not know', async () => {
    await expect(LocaleLayout(propsFor('de'))).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
  });
});
