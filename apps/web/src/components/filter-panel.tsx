'use client';

import { Badge, Button, Collapse, Group, Stack } from '@mantine/core';
import { IconAdjustmentsHorizontal, IconChevronDown, IconChevronUp } from '@tabler/icons-react';
import { useState } from 'react';

import type { IFilterPanelFold } from '@/ui-state/filter-panel-fold.interface';
import { rememberFiltersOpenAction } from '@/ui-state/ui-state.actions';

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
   * How the panel starts and what its fold is remembered under — `filterPanelFold()` of the page
   *
   * @var {IFilterPanelFold}
   */
  readonly fold: IFilterPanelFold;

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
 * The filters of a list folded behind a button. Each panel remembers its own fold per kind of device in the state
 * of the web the server reads, so the page comes folded as it was left; it is a view and never enters the address
 *
 * @param {IFilterPanelProps} props
 *
 * @returns {React.JSX.Element}
 */
export function FilterPanel({ label, count, fold, aside, children }: Readonly<IFilterPanelProps>): React.JSX.Element {
  const [opened, setOpened] = useState(fold.opened);

  /**
   * Fold or unfold the filters and remember it for this panel and kind of device, the others kept
   *
   * @returns {void}
   */
  function toggle(): void {
    const next = !opened;

    setOpened(next);
    void rememberFiltersOpenAction(fold.panel, fold.device, next).catch((error: unknown) => {
      console.warn({ message: 'Filter panel not remembered', reason: (error as Error).message });
    });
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
