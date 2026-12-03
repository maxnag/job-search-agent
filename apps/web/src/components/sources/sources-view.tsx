'use client';

import { Group, Select, Stack, Tabs } from '@mantine/core';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { SourceCandidateStatusEnum, SourceFetchModeEnum, SourceStatusEnum } from '@job-agent/shared';

import { usePathname, useRouter } from '@/i18n/navigation';
import type { SourceCandidateListType } from '@/server/schemas/source-candidate-list.schema';
import type { SourceListType } from '@/server/schemas/source-list.schema';
import { toSourceQuery } from '@/sources/source-search.helper';
import type { SourceSearchType } from '@/sources/source-search.schema';
import { SourceTabEnum } from '@/sources/source-tab.enum';

import { AddSourceForm } from './add-source-form';
import { CandidateTable } from './candidate-table';
import { SourceTable } from './source-table';

/**
 * Props of the section sources
 */
interface ISourcesViewProps {
  /**
   * The tab and the filters of the address
   *
   * @var {SourceSearchType}
   */
  readonly search: SourceSearchType;

  /**
   * The sources — read only for the tab of sources
   *
   * @var {SourceListType}
   */
  readonly sources: SourceListType;

  /**
   * The candidates — read only for the tab of candidates
   *
   * @var {SourceCandidateListType}
   */
  readonly candidates: SourceCandidateListType;

  /**
   * The request came from a phone: compact filters, the form on the whole screen
   *
   * @var {boolean}
   */
  readonly phone: boolean;
}

/**
 * The tabs *Sources* / *Candidates* with their filters. The tab lives in the address like a filter, so a link opens
 * the same tab; a switch runs in a transition and the table dims until the server sends the other list
 *
 * @param {ISourcesViewProps} props
 *
 * @returns {React.JSX.Element}
 */
export function SourcesView({ search, sources, candidates, phone }: Readonly<ISourcesViewProps>): React.JSX.Element {
  const t = useTranslations('sources');
  const tEnums = useTranslations('enums');
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const size = phone ? 'xs' : 'sm';

  /**
   * Open the section with the tab or a filter changed
   *
   * @param {Partial<SourceSearchType>} changes
   *
   * @returns {void}
   */
  function update(changes: Partial<SourceSearchType>): void {
    const query = toSourceQuery({ ...search, ...changes }).toString();

    startTransition(() => {
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  return (
    <Tabs value={search.tab} onChange={tab => update({ tab: (tab as SourceTabEnum | null) ?? SourceTabEnum.SOURCES })} keepMounted={false}>
      <Tabs.List mb="md">
        <Tabs.Tab value={SourceTabEnum.SOURCES}>{t('tabs.sources')}</Tabs.Tab>
        <Tabs.Tab value={SourceTabEnum.CANDIDATES}>{t('tabs.candidates')}</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value={SourceTabEnum.SOURCES}>
        <Stack gap="md">
          <Group gap="sm" align="flex-end" wrap="wrap">
            <Select
              size={size}
              label={t('filters.status')}
              placeholder={t('filters.any')}
              data={Object.values(SourceStatusEnum).map(value => ({ value, label: tEnums(`sourceStatus.${value}`) }))}
              value={search.status ?? null}
              onChange={value => update({ status: value ?? undefined })}
              clearable
            />
            <Select
              size={size}
              label={t('filters.fetchMode')}
              placeholder={t('filters.any')}
              data={Object.values(SourceFetchModeEnum).map(value => ({ value, label: tEnums(`fetchMode.${value}`) }))}
              value={search.fetchMode ?? null}
              onChange={value => update({ fetchMode: value ?? undefined })}
              clearable
            />
            <Select
              size={size}
              label={t('filters.active')}
              placeholder={t('filters.any')}
              data={[
                { value: 'true', label: t('table.on') },
                { value: 'false', label: t('table.off') }
              ]}
              value={search.active === undefined ? null : String(search.active)}
              onChange={value => update({ active: value === null ? undefined : value === 'true' })}
              clearable
            />
            <AddSourceForm phone={phone} />
          </Group>
          <SourceTable sources={sources} fetching={isPending} search={search} onChange={update} />
        </Stack>
      </Tabs.Panel>
      <Tabs.Panel value={SourceTabEnum.CANDIDATES}>
        <Stack gap="md">
          <Group gap="sm" align="flex-end">
            <Select
              size={size}
              label={t('filters.status')}
              placeholder={t('filters.any')}
              data={Object.values(SourceCandidateStatusEnum).map(value => ({ value, label: tEnums(`candidateStatus.${value}`) }))}
              value={search.candidateStatus ?? null}
              onChange={value => update({ candidateStatus: value ?? undefined })}
              clearable
            />
          </Group>
          <CandidateTable candidates={candidates} fetching={isPending} search={search} onChange={update} />
        </Stack>
      </Tabs.Panel>
    </Tabs>
  );
}
