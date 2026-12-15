import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { ApplicationStatusEnum } from '@job-agent/shared';

import { renderWithProviders } from '../../../test/render';
import { ApplicationStatusChart } from './application-status-chart';

/**
 * A status by its value on the wire
 *
 * @param {string} value
 *
 * @returns {ApplicationStatusEnum}
 */
const status = (value: string): ApplicationStatusEnum => value as ApplicationStatusEnum;

const STATUSES = {
  statuses: [
    { status: status('applied'), count: 24 },
    { status: status('responded'), count: 61 },
    { status: status('rejected'), count: 45 }
  ],
  silent: 0,
  total: 130,
  answered: 45
};

describe('ApplicationStatusChart', () => {
  it('shows every status with its count, the receipt and the unanswered named as what they are', () => {
    renderWithProviders(<ApplicationStatusChart statuses={STATUSES} />);

    expect(screen.getByText('Sent, no answer yet')).toBeDefined();
    expect(screen.getByText('Auto-reply only')).toBeDefined();
    expect(screen.getByText('Rejected')).toBeDefined();
    expect(screen.getByText('Silent > 14 days')).toBeDefined();
    expect(screen.getByText('61')).toBeDefined();
  });

  it('paints a refusal red and keeps a status of zero as a line of a pixel', () => {
    renderWithProviders(<ApplicationStatusChart statuses={STATUSES} />);

    expect(screen.getByText('Rejected').getAttribute('style')).toContain('red');
    expect(screen.getByText('Offer').getAttribute('style')).toContain('width: 1px');
  });

  it('says the share of the applications the companies answered', () => {
    renderWithProviders(<ApplicationStatusChart statuses={STATUSES} />);

    expect(screen.getByText('Companies answered 45 of 130 (35%)')).toBeDefined();
  });

  it('says there is no application yet', () => {
    renderWithProviders(<ApplicationStatusChart statuses={{ statuses: [], silent: 0, total: 0, answered: 0 }} />);

    expect(screen.getByText('No applications yet')).toBeDefined();
  });
});
