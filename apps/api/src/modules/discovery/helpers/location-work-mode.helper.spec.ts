import { describe, expect, it } from 'vitest';

import { workModeFromLocation } from './location-work-mode.helper.js';

describe('workModeFromLocation', () => {
  it.each(['Ukraine - Remote', 'Remote, Ukraine', 'REMOTE'])('reads remote work from "%s"', location => {
    expect(workModeFromLocation(location)).toBe('remote');
  });

  it.each(['Ukraine', 'Kyiv (Hybrid / Remote)', 'Remote or office', 'Remote / On-site', 'Remoteville', null])(
    'does not guess the mode of "%s"',
    location => {
      expect(workModeFromLocation(location)).toBeNull();
    }
  );
});
