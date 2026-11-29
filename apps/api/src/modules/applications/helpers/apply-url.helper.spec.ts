import { describe, expect, it } from 'vitest';

import { applyURL } from './apply-url.helper.js';

describe('applyURL', () => {
  it('applies on the page of the position when it is opened', () => {
    expect(applyURL('https://careers.example.com/jobs/7', null)).toBe('https://careers.example.com/jobs/7');
  });

  it('applies on the copy on the board of the company when the page is never opened', () => {
    expect(applyURL('https://www.linkedin.com/jobs/view/7', 'https://boards.example.com/northwind/7')).toBe(
      'https://boards.example.com/northwind/7'
    );
  });
});
