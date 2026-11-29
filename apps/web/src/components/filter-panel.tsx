'use client';

import { Badge, Button, Collapse, Group, Stack } from '@mantine/core';
import { IconAdjustmentsHorizontal, IconChevronDown, IconChevronUp } from '@tabler/icons-react';
import { useState } from 'react';

import { FILTER_PANEL_COOKIE, FILTER_PANEL_COOKIE_MAX_AGE, serializeFilterPanelCookie } from '@/vacancies/filter-panel.cookie';

/**
 * Props of the fold of the filters
 */
interface IFilterPanelProps {
  /**
   * Text of the button
   *
   * @var {string}
   */
  readonly label: string;

  /**
   * How many filters are in force — shown on the button
   *
   * @var {number}
   */
  readonly count: number;

  /**
   * The request came from a phone: the fold is remembered for a phone
   *
   * @var {boolean}
   */
  readonly phone: boolean;

  /**
   * The filters start open — as the owner left them on this kind of device
   *
   * @var {boolean}
   */
  readonly initiallyOpened: boolean;

  /**
   * Shown next to the button
   *
   * @var {React.ReactNode}
   */
  readonly aside?: React.ReactNode;

  /**
   * The filters
   *
   * @var {React.ReactNode}
   */
  readonly children: React.ReactNode;
}

/**
 * The filters of a list folded behind a button. The fold is remembered per kind of device in one cookie for every list,
 * which the server reads, so the page comes folded as it was left; it is a view and never enters the address
 *
 * @param {IFilterPanelProps} props
 *
 * @returns {React.JSX.Element}
 */
export function FilterPanel({ label, count, phone, initiallyOpened, aside, children }: Readonly<IFilterPanelProps>): React.JSX.Element {
  const [opened, setOpened] = useState(initiallyOpened);

  /**
   * Fold or unfold the filters and remember it for this kind of device, the other kept
   *
   * @returns {void}
   */
  function toggle(): void {
    const next = !opened;
    const current = document.cookie
      .split('; ')
      .find(entry => entry.startsWith(`${FILTER_PANEL_COOKIE}=`))
      ?.slice(FILTER_PANEL_COOKIE.length + 1);
    const value = serializeFilterPanelCookie(current, phone ? 'phone' : 'desktop', next);

    setOpened(next);
    document.cookie = `${FILTER_PANEL_COOKIE}=${value}; path=/; max-age=${FILTER_PANEL_COOKIE_MAX_AGE}; samesite=lax`;
  }

  return (
    <Stack gap="md">
      <Group gap="xs">
        <Button
          variant="default"
          size="xs"
          leftSection={<IconAdjustmentsHorizontal size={16} />}
          rightSection={opened ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />}
          onClick={toggle}
          aria-expanded={opened}>
          {label}
          <Badge size="sm" circle ml={6}>
            {count}
          </Badge>
        </Button>
        {aside}
      </Group>
      <Collapse expanded={opened}>{children}</Collapse>
    </Stack>
  );
}
