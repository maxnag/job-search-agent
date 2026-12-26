import type { IATSPosition } from '../../ats/interfaces/a-t-s-client.interface.js';

/**
 * Positions of a proposed board shown on its card
 *
 * @type {number}
 */
const CARD_EXAMPLES = 3;

/**
 * The first positions as lines of the card: the title and the place
 *
 * @param {readonly IATSPosition[]} positions
 *
 * @returns {string[]}
 */
export function positionExamples(positions: readonly IATSPosition[]): string[] {
  return positions.slice(0, CARD_EXAMPLES).map(position => [position.title, position.location].filter(value => !!value).join(' — '));
}
