import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { VacancyMatchVerdictEnum, VacancyStageEnum } from '@job-agent/shared';

import { renderWithProviders } from '../../../test/render';
import { VacancyFilterSets } from './vacancy-filter-sets';

describe('VacancyFilterSets', () => {
  it('puts the defaults in force and clears every other filter', async () => {
    const onChange = vi.fn();

    renderWithProviders(<VacancyFilterSets ofCompany={false} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Default filters' }));

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        stage: [VacancyStageEnum.LISTED, VacancyStageEnum.EXTRACTED],
        verdict: [VacancyMatchVerdictEnum.FIT, VacancyMatchVerdictEnum.ALMOST],
        country: ['IL', 'UA'],
        sinceDays: 3,
        q: undefined,
        sourceId: undefined,
        closed: undefined,
        viewed: false
      })
    );
  });

  it('puts Not Fit in force: the defaults with any stage and any verdict', async () => {
    const onChange = vi.fn();

    renderWithProviders(<VacancyFilterSets ofCompany={false} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Not Fit' }));

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ stage: [], verdict: [], country: ['IL', 'UA'], sinceDays: 3 }));
  });

  it('offers a company page one reset to no filter at all', async () => {
    const onChange = vi.fn();

    renderWithProviders(<VacancyFilterSets ofCompany onChange={onChange} />);

    expect(screen.getAllByRole('button').map(button => button.textContent)).toEqual(['Clear filters']);
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ stage: [], verdict: [], country: [], level: [], lastAction: [], sinceDays: undefined, viewed: true })
    );
  });
});
