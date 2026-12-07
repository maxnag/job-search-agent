import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '../../test/render';
import { CheckedOption } from './checked-option';

describe('CheckedOption', () => {
  it('puts a dim check before a picked option', () => {
    const { container } = renderWithProviders(<CheckedOption checked>Extracted</CheckedOption>);
    const check = container.querySelector('svg');

    expect(screen.getByText('Extracted')).toBeDefined();
    expect(check).not.toBeNull();
    expect(check?.getAttribute('style')).toContain('opacity: 0.4');
  });

  it.each([false, undefined])('shows an option not picked (%s) without a check', checked => {
    const { container } = renderWithProviders(<CheckedOption checked={checked}>Closed</CheckedOption>);

    expect(screen.getByText('Closed')).toBeDefined();
    expect(container.querySelector('svg')).toBeNull();
  });
});
