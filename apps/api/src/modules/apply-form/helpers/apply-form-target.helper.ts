import { ATSKindEnum, SourceFetchModeEnum } from '@job-agent/shared';

import { parseATSBoard } from '../../ats/helpers/a-t-s-board.helper.js';
import { isPostingId, parseATSPosting } from '../../ats/helpers/a-t-s-posting.helper.js';
import type { IATSPosting } from '../../ats/interfaces/a-t-s-posting.interface.js';
import type { IApplyFormTarget, IApplyFormVacancy } from '../interfaces/apply-form-target.interface.js';

/**
 * Placeholder of the title in a Comeet link — Comeet finds the position by its uid and ignores the title
 *
 * @type {string}
 */
const COMEET_TITLE = 'position';

/**
 * Sources whose vacancies are pages of the company site — the crawler reads them anyway, the form of a board may be
 * embedded in them
 *
 * @type {ReadonlySet<SourceFetchModeEnum>}
 */
const CAREER_PAGE_MODES: ReadonlySet<SourceFetchModeEnum> = new Set([SourceFetchModeEnum.HTML, SourceFetchModeEnum.RENDERED]);

/**
 * Where the application form of a vacancy is: for a source read through a board — the position on that board, so a
 * link to the site of the company does not matter; otherwise — the board a link of the vacancy leads to (its copy on
 * the board first); otherwise, for a career page — the page of the vacancy itself, the embedded form is told when it
 * opens. `undefined` — a vacancy from an e-mail with no copy on a known board: its link is LinkedIn, Glassdoor or a job
 * site, never opened by the agent
 *
 * @param {IApplyFormVacancy} vacancy
 *
 * @returns {IApplyFormTarget | undefined}
 */
export function applyFormTarget(vacancy: IApplyFormVacancy): IApplyFormTarget | undefined {
  const posting = sourcePosting(vacancy) ?? parseATSPosting(vacancy.textURL ?? vacancy.url);

  if (posting) {
    return { kind: posting.kind, url: applyFormURL(posting) };
  }

  if (CAREER_PAGE_MODES.has(vacancy.sourceMode) && URL.parse(vacancy.url)?.protocol === 'https:') {
    return { kind: null, url: vacancy.url };
  }

  return undefined;
}

/**
 * The page with the application form of a position: Greenhouse — the page of the job, the form at its bottom;
 * Lever — the form page of the posting; Comeet — the page of the position, the form in a frame it gives a token to
 *
 * @param {IATSPosting} posting
 *
 * @returns {string}
 */
export function applyFormURL(posting: IATSPosting): string {
  const id = encodeURIComponent(posting.externalId);

  switch (posting.kind) {
    case ATSKindEnum.GREENHOUSE: {
      return `https://job-boards.greenhouse.io/${encodeURIComponent(posting.board)}/jobs/${id}`;
    }

    case ATSKindEnum.LEVER: {
      return `https://jobs.lever.co/${encodeURIComponent(posting.board)}/${id}/apply`;
    }

    case ATSKindEnum.COMEET: {
      const board = posting.board
        .split('/')
        .map(segment => encodeURIComponent(segment))
        .join('/');

      return `https://www.comeet.com/jobs/${board}/${COMEET_TITLE}/${id}`;
    }
  }
}

/**
 * The position on the board of a source read through an applicant tracking system
 *
 * @param {IApplyFormVacancy} vacancy
 *
 * @returns {IATSPosting | undefined}
 */
function sourcePosting(vacancy: IApplyFormVacancy): IATSPosting | undefined {
  if (vacancy.sourceMode !== SourceFetchModeEnum.ATS || !vacancy.externalId || !isPostingId(vacancy.externalId)) {
    return undefined;
  }

  const board = parseATSBoard(vacancy.sourceURL);

  return board ? { ...board, externalId: vacancy.externalId } : undefined;
}
