'use client';

import { Highlight } from '@mantine/core';

/**
 * Props of a text with the searched part marked
 */
interface ISearchHighlightProps {
  /**
   * Text of a row
   *
   * @var {string}
   */
  readonly text: string;

  /**
   * Text of the search field; none — the text as it is
   *
   * @var {string}
   */
  readonly query?: string;
}

/**
 * The text with every part the search field found marked, case aside — as the browser marks a search on the page.
 * The font and the color come from around it, so a link stays a link
 *
 * @param {ISearchHighlightProps} props
 *
 * @returns {React.JSX.Element}
 */
export function SearchHighlight({ text, query }: Readonly<ISearchHighlightProps>): React.JSX.Element {
  if (!query) {
    return <>{text}</>;
  }

  return (
    <Highlight span inherit highlight={query}>
      {text}
    </Highlight>
  );
}
