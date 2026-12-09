'use client';

import { AppShell, Burger, Group, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useTranslations } from 'next-intl';
import { Suspense, useEffect, useRef, useState } from 'react';

import { Link } from '@/i18n/navigation';

import { ColorSchemeToggle } from './color-scheme-toggle';
import { LocaleSwitcher } from './locale-switcher';
import { NavLinks } from './nav-links';
import { NAVBAR_COLLAPSED_COOKIE, NAVBAR_COLLAPSED_COOKIE_MAX_AGE } from './navbar.cookie';

/**
 * Props of the frame of every page
 */
interface IAppLayoutProps {
  /**
   * State of the API, rendered on the server and handed in ready — a client component cannot await the API itself
   *
   * @var {React.ReactNode}
   */
  readonly apiStatus: React.ReactNode;

  /**
   * Mark of the section applications in the menu — the replies waiting for the owner, rendered on the server
   *
   * @var {React.ReactNode}
   */
  readonly applicationsBadge?: React.ReactNode;

  /**
   * Content of the page
   *
   * @var {React.ReactNode}
   */
  readonly children: React.ReactNode;

  /**
   * The request came from a phone: the menu hides behind the burger at any width and the header is short
   *
   * @var {boolean}
   */
  readonly phone: boolean;

  /**
   * The menu of a computer starts folded into a strip of icons — as the owner left it; always `false` on a phone
   *
   * @var {boolean}
   */
  readonly navbarCollapsed?: boolean;
}

/**
 * Width from which a phone would show the menu beside the page — none does: the menu of a phone stays behind the
 * burger even turned sideways
 *
 * @type {number}
 */
const PHONE_NAVBAR_BREAKPOINT_PX = 10_000;

/**
 * Width of the unfolded menu
 *
 * @type {number}
 */
const NAVBAR_WIDTH_PX = 220;

/**
 * Width of the menu of a computer folded into a strip of icons
 *
 * @type {number}
 */
const NAVBAR_STRIP_WIDTH_PX = 60;

/**
 * Pause before the menu opened by the pointer folds back — the pointer crosses from the burger to the menu without the
 * menu blinking
 *
 * @type {number}
 */
const PEEK_CLOSE_DELAY_MS = 200;

/**
 * Remember on this computer whether the menu is folded
 *
 * @param {boolean} collapsed
 *
 * @returns {void}
 */
function writeNavbarCollapsed(collapsed: boolean): void {
  document.cookie = `${NAVBAR_COLLAPSED_COOKIE}=${collapsed ? 1 : 0}; path=/; max-age=${NAVBAR_COLLAPSED_COOKIE_MAX_AGE}; samesite=lax`;
}

/**
 * Frame of every page: header with the name that opens the vacancies, the API state, language and theme, the menu of
 * the sections, the content. A client component because the menu opens and closes. On a phone the burger opens the
 * menu over the page. On a computer the menu stands beside the page; the burger folds it into a strip of icons and
 * back, remembered in a cookie the server reads. The pointer on the folded strip or on the burger opens the menu over
 * the page, without moving it, until the pointer leaves or a section is chosen. A phone is told by the server from its
 * `User-Agent`, so its layout does not change when it is turned; a computer keeps its menu at any width of the window
 *
 * @param {IAppLayoutProps} props
 *
 * @returns {React.JSX.Element}
 */
export function AppLayout({
  apiStatus,
  applicationsBadge,
  children,
  phone,
  navbarCollapsed = false
}: Readonly<IAppLayoutProps>): React.JSX.Element {
  const t = useTranslations();
  const [opened, { toggle, close }] = useDisclosure();
  const [collapsed, setCollapsed] = useState(navbarCollapsed);
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(peekTimer.current), []);

  const openPeek = (): void => {
    clearTimeout(peekTimer.current);

    if (collapsed) {
      setPeek(true);
    }
  };

  const closePeekLater = (): void => {
    clearTimeout(peekTimer.current);
    peekTimer.current = setTimeout(() => setPeek(false), PEEK_CLOSE_DELAY_MS);
  };

  const closePeek = (): void => {
    clearTimeout(peekTimer.current);
    setPeek(false);
  };

  const toggleCollapsed = (): void => {
    closePeek();
    setCollapsed(!collapsed);
    writeNavbarCollapsed(!collapsed);
  };

  const navigate = phone ? close : closePeek;
  const burgerLabel = t(collapsed ? 'nav.expand' : 'nav.collapse');
  const strip = collapsed && !peek;
  const hover = phone ? {} : { onMouseEnter: openPeek, onMouseLeave: closePeekLater };

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={
        phone
          ? { width: NAVBAR_WIDTH_PX, breakpoint: PHONE_NAVBAR_BREAKPOINT_PX, collapsed: { mobile: !opened } }
          : { width: collapsed ? NAVBAR_STRIP_WIDTH_PX : NAVBAR_WIDTH_PX, breakpoint: 0 }
      }
      padding="md">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger
              opened={phone && opened}
              onClick={phone ? toggle : toggleCollapsed}
              size="sm"
              aria-label={phone ? t('nav.menu') : burgerLabel}
              {...hover}
            />
            <Title order={4} style={{ whiteSpace: 'nowrap' }}>
              <Link href="/vacancies" onClick={navigate} style={{ color: 'inherit', textDecoration: 'none' }}>
                {phone ? t('app.shortTitle') : t('app.title')}
              </Link>
            </Title>
          </Group>
          <Group gap="sm" wrap="nowrap">
            {apiStatus}
            <Suspense>
              <LocaleSwitcher />
            </Suspense>
            <ColorSchemeToggle />
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="xs" style={peek ? { width: NAVBAR_WIDTH_PX, boxShadow: 'var(--mantine-shadow-md)' } : undefined} {...hover}>
        <NavLinks onNavigate={navigate} compact={strip} applicationsBadge={applicationsBadge} />
      </AppShell.Navbar>
      <AppShell.Main>{children}</AppShell.Main>
    </AppShell>
  );
}
