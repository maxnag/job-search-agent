'use client';

import { Button } from '@mantine/core';
import { IconFilterOff, IconFilterX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';

import type { IVacancySearchDefaults } from '@/vacancies/vacancy-search-defaults.interface';
import {
  VACANCY_SEARCH_DEFAULTS,
  VACANCY_SEARCH_NONE,
  VACANCY_SEARCH_NOT_FIT,
  type VacancySearchType
} from '@/vacancies/vacancy-search.schema';

/**
 * The filters a set puts in force, every other filter cleared
 *
 * @param {IVacancySearchDefaults} set
 *
 * @returns {Partial<VacancySearchType>}
 */
function filtersOf(set: IVacancySearchDefaults): Partial<VacancySearchType> {
  return {
    stage: [...set.stage],
    verdict: [...set.verdict],
    country: [...set.country],
    level: [...set.level],
    lastAction: [...set.lastAction],
    sinceDays: set.sinceDays,
    sourceId: undefined,
    city: undefined,
    workMode: undefined,
    q: undefined,
    reason: undefined,
    company: undefined,
    closed: undefined,
    viewed: set.viewed
  };
}

/**
 * Props of the sets of filters
 */
interface IVacancyFilterSetsProps {
  /**
   * The list of one company page: no sets, only a reset to no filter
   *
   * @var {boolean}
   */
  readonly ofCompany: boolean;

  /**
   * Open the list with the filters of a set
   *
   * @var {(changes: Partial<VacancySearchType>) => void}
   */
  readonly onChange: (changes: Partial<VacancySearchType>) => void;
}

/**
 * Sets of filters next to the fold of the panel, so they are at hand with the panel folded too: «Default filters» and
 * «Not Fit» on `/vacancies`, «Clear filters» on a company page
 *
 * @param {IVacancyFilterSetsProps} props
 *
 * @returns {React.JSX.Element}
 */
export function VacancyFilterSets({ ofCompany, onChange }: Readonly<IVacancyFilterSetsProps>): React.JSX.Element {
  const t = useTranslations('vacancies.filters');

  if (ofCompany) {
    return (
      <Button size="xs" variant="subtle" leftSection={<IconFilterOff size={16} />} onClick={() => onChange(filtersOf(VACANCY_SEARCH_NONE))}>
        {t('clear')}
      </Button>
    );
  }

  return (
    <>
      <Button
        size="xs"
        variant="subtle"
        leftSection={<IconFilterOff size={16} />}
        onClick={() => onChange(filtersOf(VACANCY_SEARCH_DEFAULTS))}>
        {t('reset')}
      </Button>
      <Button
        size="xs"
        variant="subtle"
        leftSection={<IconFilterX size={16} />}
        onClick={() => onChange(filtersOf(VACANCY_SEARCH_NOT_FIT))}>
        {t('notFit')}
      </Button>
    </>
  );
}
