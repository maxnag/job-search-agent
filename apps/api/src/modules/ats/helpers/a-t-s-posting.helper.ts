import { ATSKindEnum } from '@job-agent/shared';

import type { IATSPosting } from '../interfaces/a-t-s-posting.interface.js';
import { parseATSBoard } from './a-t-s-board.helper.js';

/**
 * Id of a position as the boards write it — digits on Greenhouse, a UUID on Lever, `AB.123` on Comeet
 *
 * @type {RegExp}
 */
const POSTING_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

/**
 * Hosts of the Greenhouse job boards of the EU region — a board there is not read as a source, but its position has a
 * form like any other
 *
 * @type {ReadonlyMap<string, string>}
 */
const GREENHOUSE_EU_HOSTS: ReadonlyMap<string, string> = new Map([
  ['job-boards.eu.greenhouse.io', 'job-boards.greenhouse.io'],
  ['boards.eu.greenhouse.io', 'boards.greenhouse.io']
]);

/**
 * Segment of a Greenhouse path before the job id: `/<board>/jobs/<id>`
 *
 * @type {string}
 */
const GREENHOUSE_JOBS = 'jobs';

/**
 * Query parameters a Greenhouse position is named by on an embedded board or a company site
 *
 * @type {readonly string[]}
 */
const GREENHOUSE_ID_PARAMS: readonly string[] = ['token', 'gh_jid'];

/**
 * The position a link leads to on a board of a supported applicant tracking system — Greenhouse
 * `/<board>/jobs/<id>` (the EU region too) or `/embed/job_app?for=<board>&token=<id>`, Lever `/<board>/<id>`, Comeet
 * `/jobs/<slug>/<company uid>/<title>/<position uid>`; `undefined` for any other link
 *
 * @param {string} url
 *
 * @returns {IATSPosting | undefined}
 */
export function parseATSPosting(url: string): IATSPosting | undefined {
  const parsed = URL.parse(url);

  if (!parsed) {
    return undefined;
  }

  const euHost = GREENHOUSE_EU_HOSTS.get(parsed.hostname.toLowerCase());

  if (euHost) {
    parsed.hostname = euHost;
  }

  const board = parseATSBoard(parsed.href);

  if (!board) {
    return undefined;
  }

  const segments = parsed.pathname.split('/').filter(segment => segment !== '');
  const externalId = postingId(board.kind, parsed, segments);

  return externalId && isPostingId(externalId) ? { ...board, externalId } : undefined;
}

/**
 * The id is written as a board writes the id of a position — nothing else goes into the link of a form
 *
 * @param {string} externalId
 *
 * @returns {boolean}
 */
export function isPostingId(externalId: string): boolean {
  return POSTING_ID.test(externalId);
}

/**
 * Id of the position in a link of a known board
 *
 * @param {ATSKindEnum} kind
 * @param {URL} url
 * @param {readonly string[]} segments
 *
 * @returns {string | undefined}
 */
function postingId(kind: ATSKindEnum, url: URL, segments: readonly string[]): string | undefined {
  switch (kind) {
    case ATSKindEnum.GREENHOUSE: {
      const fromQuery = GREENHOUSE_ID_PARAMS.map(name => url.searchParams.get(name)).find(Boolean);

      return segments[1] === GREENHOUSE_JOBS ? segments[2] : (fromQuery ?? undefined);
    }

    case ATSKindEnum.LEVER: {
      return segments[1];
    }

    case ATSKindEnum.COMEET: {
      return segments.length >= 5 ? segments[4] : undefined;
    }
  }
}
