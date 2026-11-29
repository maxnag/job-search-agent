import type { IFormFillLimits } from '../interfaces/form-filler.interface.js';

/**
 * Longest wait for a form page to go quiet — a page that keeps polling never does
 *
 * @type {number}
 */
const SETTLE_MAX_MS = 10_000;

/**
 * How long a field with suggestions may take to show them
 *
 * @type {number}
 */
const SUGGESTION_TIMEOUT_MS = 5000;

/**
 * How long a board may read an attached resume — Lever fills the fields itself from it
 *
 * @type {number}
 */
const RESUME_READ_MS = 8000;

/**
 * The limits a form is filled in with: the configured wait for the form, the fixed waits for the rest
 *
 * @param {number} formMs
 *
 * @returns {IFormFillLimits}
 */
export function formFillLimits(formMs: number): IFormFillLimits {
  return { formMs, settleMs: SETTLE_MAX_MS, suggestionMs: SUGGESTION_TIMEOUT_MS, resumeReadMs: RESUME_READ_MS };
}
