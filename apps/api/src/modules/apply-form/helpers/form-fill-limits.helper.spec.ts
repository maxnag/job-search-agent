import { describe, expect, it } from 'vitest';

import { formFillLimits } from './form-fill-limits.helper.js';

describe('formFillLimits', () => {
  it('waits for the form as configured and for the rest of the form by the fixed limits', () => {
    expect(formFillLimits(30_000)).toEqual({ formMs: 30_000, settleMs: 10_000, suggestionMs: 5000, resumeReadMs: 8000 });
  });
});
