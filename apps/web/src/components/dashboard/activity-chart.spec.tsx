import { describe, expect, it } from 'vitest';

import type { DashboardBucketEnum } from '@job-agent/shared';

import { renderWithProviders } from '../../../test/render';
import { ActivityChart } from './activity-chart';

describe('ActivityChart', () => {
  it.each(['hour', 'day'])('draws the steps of a period that goes by %s', bucket => {
    const { container } = renderWithProviders(
      <ActivityChart
        bucket={bucket as DashboardBucketEnum}
        activity={[
          { at: bucket === 'hour' ? '2026-12-15T09:00' : '2026-12-14', vacancies: 3, applications: 1, answers: 0 },
          { at: bucket === 'hour' ? '2026-12-15T10:00' : '2026-12-15', vacancies: 5, applications: 0, answers: 1 }
        ]}
      />
    );

    expect(container.querySelector('.mantine-AreaChart-root')).not.toBeNull();
  });
});
