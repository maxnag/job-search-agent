import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '../../test/render';
import { SearchHighlight } from './search-highlight';

/**
 * The text in a cell of its own, away from the styles Mantine puts into the page
 *
 * @param {string} text
 * @param {string} query
 *
 * @returns {HTMLElement}
 */
function renderCell(text: string, query?: string): HTMLElement {
  renderWithProviders(
    <div data-testid="cell">
      <SearchHighlight text={text} query={query} />
    </div>
  );

  return screen.getByTestId('cell');
}

describe('SearchHighlight', () => {
  it('marks every part the search found, case aside', () => {
    const container = renderCell('Security Engineer, AppSec', 'sec');
    const marks = [...container.querySelectorAll('mark')].map(mark => mark.textContent);

    expect(marks).toEqual(['Sec', 'Sec']);
    expect(container.textContent).toBe('Security Engineer, AppSec');
  });

  it('is a span that keeps the font of the text around it', () => {
    const container = renderCell('Acme', 'ac');

    expect(container.querySelector('span[data-inherit]')).not.toBeNull();
  });

  it.each([undefined, ''])('shows the text as it is without a search (%j)', query => {
    const container = renderCell('Acme Ltd', query);

    expect(container.querySelector('mark')).toBeNull();
    expect(container.textContent).toBe('Acme Ltd');
  });

  it('shows the text as it is when the search is not in it', () => {
    const container = renderCell('Acme Ltd', 'globex');

    expect(container.querySelector('mark')).toBeNull();
    expect(container.textContent).toBe('Acme Ltd');
  });
});
