import { SourceFetchModeEnum } from '@job-agent/shared';

import { atsAddresses, parseATSBoard } from '../../ats/helpers/a-t-s-board.helper.js';
import { isPostingId } from '../../ats/helpers/a-t-s-name.helper.js';
import { parseATSPosting } from '../../ats/helpers/a-t-s-posting.helper.js';
import type { IATSPosting } from '../../ats/interfaces/a-t-s-posting.interface.js';
import type { IApplyFormTarget, IApplyFormVacancy } from '../interfaces/apply-form-target.interface.js';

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
 * opens. A position of a source on a board whose form no filler knows is opened as such a page. `undefined` — a
 * vacancy from an e-mail with no copy on a known board: its link is LinkedIn, Glassdoor or a job site, never opened by
 * the agent
 *
 * @param {IApplyFormVacancy} vacancy
 *
 * @returns {IApplyFormTarget | undefined}
 */
export function applyFormTarget(vacancy: IApplyFormVacancy): IApplyFormTarget | undefined {
  const boardPosting = sourcePosting(vacancy);
  const posting = boardPosting ?? parseATSPosting(vacancy.textURL ?? vacancy.url);
  const formURL = posting && applyFormURL(posting);

  if (posting && formURL) {
    return { kind: posting.kind, url: formURL };
  }

  if ((boardPosting || CAREER_PAGE_MODES.has(vacancy.sourceMode)) && URL.parse(vacancy.url)?.protocol === 'https:') {
    return { kind: null, url: vacancy.url };
  }

  return undefined;
}

/**
 * Link to the application form of a position; `undefined` when no filler knows the forms of its system
 *
 * @param {IATSPosting} posting
 *
 * @returns {string | undefined}
 */
export function applyFormURL(posting: IATSPosting): string | undefined {
  return atsAddresses(posting.kind).applyFormURL?.(posting, posting.externalId);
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
