/**
 * How the listing of a source is loaded: a plain request, rendered in a headless browser for lists drawn by
 * JavaScript, through the public job board of the applicant tracking system the company publishes its positions in,
 * from an RSS or Atom feed whose entries link to vacancy pages, or from the job alerts e-mailed from one sender
 * domain — such a source is created by the mail reading, never scanned. `manual` holds the vacancies the owner added
 * by their link; it has no listing either, is created on its first vacancy and never scanned
 */
export enum SourceFetchModeEnum {
  HTML = 'html',
  RENDERED = 'rendered',
  ATS = 'ats',
  FEED = 'feed',
  JOB_MAIL = 'job_mail',
  MANUAL = 'manual'
}

/**
 * Fetch modes of a source without a listing: never scanned, never compared with the career pages, its vacancies read
 * one by one
 *
 * @type {readonly SourceFetchModeEnum[]}
 */
export const UNLISTED_FETCH_MODES: readonly SourceFetchModeEnum[] = [SourceFetchModeEnum.JOB_MAIL, SourceFetchModeEnum.MANUAL];

/**
 * Whether a source of this fetch mode has no listing: it is never scanned
 *
 * @param {SourceFetchModeEnum} mode
 *
 * @returns {boolean}
 */
export function isUnlistedFetchMode(mode: SourceFetchModeEnum): boolean {
  return UNLISTED_FETCH_MODES.includes(mode);
}
