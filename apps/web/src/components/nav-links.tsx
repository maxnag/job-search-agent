'use client';

import { NavLink, Tooltip } from '@mantine/core';
import {
  IconBriefcase,
  IconBuildingSkyscraper,
  IconChartBar,
  IconFileCv,
  IconHeartbeat,
  IconSend,
  IconWorldWww
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';

import { Link, usePathname } from '@/i18n/navigation';

/**
 * Sections of the menu: address and dictionary key; the home page first
 *
 * @type {readonly { href: string, key: string, icon: typeof IconBriefcase }[]}
 */
const SECTIONS = [
  { href: '/', key: 'home', icon: IconChartBar },
  { href: '/vacancies', key: 'vacancies', icon: IconBriefcase },
  { href: '/applications', key: 'applications', icon: IconSend },
  { href: '/companies', key: 'companies', icon: IconBuildingSkyscraper },
  { href: '/sources', key: 'sources', icon: IconWorldWww },
  { href: '/resumes', key: 'resumes', icon: IconFileCv },
  { href: '/system', key: 'system', icon: IconHeartbeat }
] as const;

/**
 * Props of the menu
 */
interface INavLinksProps {
  /**
   * Called after a section is chosen — closes the menu on a phone
   *
   * @var {() => void}
   */
  readonly onNavigate?: () => void;

  /**
   * Icons only, the name of a section in a tooltip — the menu of a computer folded into a strip
   *
   * @var {boolean}
   */
  readonly compact?: boolean;

  /**
   * Mark beside the section applications — the replies waiting for the owner; the strip of icons shows none
   *
   * @var {React.ReactNode}
   */
  readonly applicationsBadge?: React.ReactNode;
}

/**
 * Menu of the sections; the section of the current address is highlighted — the home page only on its own
 * address. Folded, it shows the icons alone and names a section in a tooltip and to a screen reader. A client
 * component: it reads the address in the browser with `usePathname`
 *
 * @param {INavLinksProps} props
 *
 * @returns {React.JSX.Element}
 */
export function NavLinks({ onNavigate, compact = false, applicationsBadge }: INavLinksProps): React.JSX.Element {
  const t = useTranslations('nav');
  const pathname = usePathname();

  return (
    <>
      {SECTIONS.map(section => (
        <Tooltip key={section.key} label={t(section.key)} position="right" disabled={!compact} withinPortal>
          <NavLink
            component={Link}
            href={section.href}
            label={compact ? undefined : t(section.key)}
            aria-label={compact ? t(section.key) : undefined}
            leftSection={<section.icon size={18} stroke={1.5} />}
            rightSection={!compact && section.key === 'applications' ? applicationsBadge : undefined}
            active={section.href === '/' ? pathname === '/' : pathname.startsWith(section.href)}
            onClick={onNavigate}
          />
        </Tooltip>
      ))}
    </>
  );
}
