import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '../../test/render';
import { ErrorReference } from './error-reference';

describe('ErrorReference', () => {
  it('shows the request id of a failure in the language of the page', () => {
    renderWithProviders(<ErrorReference requestId="0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d" />, 'uk');

    expect(screen.getByText('Ідентифікатор запиту:')).toBeDefined();
    expect(screen.getByText('0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d')).toBeDefined();
  });

  it('is a line of its own that a paragraph may hold — never a paragraph itself', () => {
    renderWithProviders(<ErrorReference requestId="0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d" />);

    const line = screen.getByText('Request id:');

    expect(line.tagName).toBe('SPAN');
    expect(line.style.display).toBe('block');
  });

  it.each([
    ['none', undefined],
    ['an empty one', null]
  ])('shows nothing for %s', (_case, requestId) => {
    renderWithProviders(<ErrorReference requestId={requestId} />);

    expect(screen.queryByText('Request id:')).toBeNull();
  });
});
