'use client';

import { Badge, CloseButton, Group, MultiSelect, Pill, Select, SimpleGrid, Stack, Switch, Text, Tooltip } from '@mantine/core';
import { useTranslations } from 'next-intl';

import { SeniorityLevelEnum, VacancyLastActionEnum, VacancyMatchVerdictEnum, VacancyStageEnum, WorkModeEnum } from '@job-agent/shared';

import { DebouncedText } from '@/components/debounced-text';
import { DEFAULT_COUNTRIES } from '@/search/default-countries.constants';
import type { VacancyFilterOptionsType } from '@/server/schemas/vacancy-filter-options.schema';
import { VACANCY_PERIODS, type VacancySearchType } from '@/vacancies/vacancy-search.schema';

/**
 * A hint shows on hover, on focus and on a tap — a phone has no hover
 *
 * @type {{ hover: boolean, focus: boolean, touch: boolean }}
 */
const TOOLTIP_EVENTS = { hover: true, focus: true, touch: true };

/**
 * Entries of the city select: `IL, Tel Aviv` — the country first, so the list reads grouped by country, the default
 * countries before the others. The value is the city alone, as the address and the API take it; a city name met in two
 * countries is offered once, with the default country
 *
 * @param {VacancyFilterOptionsType['cities']} cities
 *
 * @returns {{ value: string, label: string }[]}
 */
function cityOptions(cities: VacancyFilterOptionsType['cities']): { value: string; label: string }[] {
  const seen = new Set<string>();
  const ordered = [
    ...DEFAULT_COUNTRIES.flatMap(country => cities.filter(city => city.country === country)),
    ...cities.filter(({ country }) => country === null || !DEFAULT_COUNTRIES.includes(country))
  ];

  return ordered.flatMap(({ country, city }) => {
    if (seen.has(city)) {
      return [];
    }

    seen.add(city);

    return [{ value: city, label: country ? `${country}, ${city}` : city }];
  });
}

/**
 * Props of the filters of the list
 */
interface IVacancyFiltersProps {
  /**
   * Filters of the page shown now
   *
   * @var {VacancySearchType}
   */
  readonly search: VacancySearchType;

  /**
   * Values the selects offer
   *
   * @var {VacancyFilterOptionsType}
   */
  readonly options: VacancyFilterOptionsType;

  /**
   * Open the list with some filters changed
   *
   * @var {(changes: Partial<VacancySearchType>) => void}
   */
  readonly onChange: (changes: Partial<VacancySearchType>) => void;

  /**
   * Small fields, two or more to a row — the filters of a phone
   *
   * @var {boolean}
   */
  readonly compact: boolean;

  /**
   * The list of one company page: it always shows the opened vacancies, so their switch is not there
   *
   * @var {boolean}
   */
  readonly ofCompany: boolean;
}

/**
 * Filters of the list of vacancies. Every change goes to the address — the filters live there, not here; the
 * component only shows them and reports what the owner changed
 *
 * @param {IVacancyFiltersProps} props
 *
 * @returns {React.JSX.Element}
 */
export function VacancyFilters({ search, options, compact, ofCompany, onChange }: Readonly<IVacancyFiltersProps>): React.JSX.Element {
  const t = useTranslations('vacancies.filters');
  const tEnums = useTranslations('enums');
  const any = t('any');
  const size = compact ? 'xs' : 'sm';

  return (
    <SimpleGrid
      cols={compact ? { base: 2, xs: 3, sm: 4 } : { base: 1, sm: 2, md: 3, lg: 4 }}
      spacing={compact ? 'xs' : 'sm'}
      verticalSpacing="xs">
      <DebouncedText size={size} label={t('search')} placeholder={t('searchPlaceholder')} value={search.q} onApply={q => onChange({ q })} />
      <MultiSelect
        size={size}
        label={t('stage')}
        placeholder={search.stage.length ? undefined : any}
        data={Object.values(VacancyStageEnum).map(value => ({ value, label: tEnums(`stage.${value}`) }))}
        value={search.stage}
        onChange={values => onChange({ stage: values })}
        renderOption={({ option }) =>
          option.value === VacancyStageEnum.SKIPPED ? (
            <Tooltip multiline w={280} withArrow label={t('stageSkippedHint')} events={TOOLTIP_EVENTS}>
              <Text size={size} w="100%" style={{ cursor: 'help' }}>
                {option.label}
              </Text>
            </Tooltip>
          ) : (
            option.label
          )
        }
        renderPill={({ option, onRemove }) =>
          option.value === VacancyStageEnum.SKIPPED ? (
            <Tooltip multiline w={280} withArrow label={t('stageSkippedHint')} events={TOOLTIP_EVENTS}>
              <Pill size={size} withRemoveButton onRemove={onRemove} style={{ cursor: 'help' }}>
                {option.label}
              </Pill>
            </Tooltip>
          ) : (
            <Pill size={size} withRemoveButton onRemove={onRemove}>
              {option.label}
            </Pill>
          )
        }
        clearable
      />
      <MultiSelect
        size={size}
        label={t('verdict')}
        placeholder={search.verdict.length ? undefined : any}
        data={Object.values(VacancyMatchVerdictEnum).map(value => ({ value, label: tEnums(`verdict.${value}`) }))}
        value={search.verdict}
        onChange={values => onChange({ verdict: values })}
        clearable
      />
      <MultiSelect
        size={size}
        label={t('lastAction')}
        placeholder={search.lastAction.length ? undefined : any}
        data={Object.values(VacancyLastActionEnum).map(value => ({ value, label: tEnums(`lastAction.${value}`) }))}
        value={search.lastAction}
        onChange={values => onChange({ lastAction: values })}
        clearable
      />
      <MultiSelect
        size={size}
        label={t('country')}
        placeholder={search.country.length ? undefined : any}
        data={[...new Set([...DEFAULT_COUNTRIES, ...options.countries, ...search.country])]}
        value={search.country}
        onChange={country => onChange({ country })}
        clearable
        searchable
      />
      <Select
        size={size}
        label={t('city')}
        placeholder={any}
        data={cityOptions(options.cities)}
        value={search.city ?? null}
        onChange={value => onChange({ city: value ?? undefined })}
        clearable
        searchable
      />
      <Select
        size={size}
        label={t('workMode')}
        placeholder={any}
        data={Object.values(WorkModeEnum).map(value => ({ value, label: tEnums(`workMode.${value}`) }))}
        value={search.workMode ?? null}
        onChange={value => onChange({ workMode: value ?? undefined })}
        clearable
      />
      <MultiSelect
        size={size}
        label={t('level')}
        placeholder={search.level.length ? undefined : any}
        data={Object.values(SeniorityLevelEnum).map(value => ({ value, label: tEnums(`level.${value}`) }))}
        value={search.level}
        onChange={values => onChange({ level: values })}
        clearable
      />
      <Select
        size={size}
        label={t('source')}
        placeholder={any}
        data={options.sources.map(source => ({ value: String(source.sourceId), label: source.name }))}
        value={search.sourceId === undefined ? null : String(search.sourceId)}
        onChange={value => onChange({ sourceId: value === null ? undefined : +value })}
        clearable
        searchable
      />
      <Select
        size={size}
        label={t('period')}
        placeholder={any}
        data={VACANCY_PERIODS.map(days => ({ value: String(days), label: t('periodDays', { days }) }))}
        value={search.sinceDays === undefined ? null : String(search.sinceDays)}
        onChange={value => onChange({ sinceDays: value === null ? undefined : +value })}
        clearable
      />
      <DebouncedText
        size={size}
        label={t('reason')}
        placeholder={t('reasonPlaceholder')}
        value={search.reason}
        onApply={reason => onChange({ reason })}
      />
      <Group gap="sm" align="flex-end" wrap="wrap">
        <Stack gap="xs" mb={8}>
          <Switch
            size={size}
            label={t('closed')}
            checked={search.closed === true}
            onChange={event => onChange({ closed: event.currentTarget.checked || undefined })}
          />
          {ofCompany ? null : (
            <Switch
              size={size}
              label={t('viewed')}
              checked={search.viewed}
              onChange={event => onChange({ viewed: event.currentTarget.checked })}
            />
          )}
        </Stack>
        {search.company ? (
          <Badge
            variant="light"
            size="lg"
            tt="none"
            mb={6}
            rightSection={<CloseButton size="xs" aria-label={t('reset')} onClick={() => onChange({ company: undefined })} />}>
            {t('company', { company: search.company })}
          </Badge>
        ) : null}
      </Group>
    </SimpleGrid>
  );
}
