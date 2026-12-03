import type { AnchorProps } from '@mantine/core';

/**
 * Look of the link of a record: new — bold in the colour of links, opened — grey and of normal weight
 *
 * @param {boolean} isViewed
 *
 * @returns {Pick<AnchorProps, 'c' | 'fw'>}
 */
export function viewedLinkStyle(isViewed: boolean): Pick<AnchorProps, 'c' | 'fw'> {
  return isViewed ? { c: 'dimmed', fw: 400 } : { fw: 600 };
}
