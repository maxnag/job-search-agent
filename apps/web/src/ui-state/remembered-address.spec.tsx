import { render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RememberedAddress } from './remembered-address';

describe('RememberedAddress', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
    vi.restoreAllMocks();
  });

  it('puts the remembered query into the address of the list, without a new entry of the history', () => {
    window.history.replaceState(null, '', '/en/vacancies');

    const length = window.history.length;

    render(<RememberedAddress query="stage=listed&page=3" />);

    expect(window.location.pathname + window.location.search).toBe('/en/vacancies?stage=listed&page=3');
    expect(window.history).toHaveLength(length);
  });

  it('changes the address once in the strict mode of React, which runs the effect twice', () => {
    window.history.replaceState(null, '', '/en/vacancies');

    const replaceState = vi.spyOn(window.history, 'replaceState');

    render(
      <StrictMode>
        <RememberedAddress query="stage=listed" />
      </StrictMode>
    );

    expect(replaceState).toHaveBeenCalledOnce();
  });

  it.each([
    ['nothing was remembered', '/en/vacancies', undefined, '/en/vacancies'],
    ['the address already names its query', '/en/vacancies?q=react', 'stage=listed', '/en/vacancies?q=react']
  ])('leaves the address as it is when %s', (_case, address, query, expected) => {
    window.history.replaceState(null, '', address);

    render(<RememberedAddress query={query} />);

    expect(window.location.pathname + window.location.search).toBe(expected);
  });
});
