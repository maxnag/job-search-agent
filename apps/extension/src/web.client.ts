import type { IPastedVacancyAnswer, IPastedVacancyError, IPastedVacancyRequest } from '@job-agent/shared';

import { AnalysisError } from './analysis.error.js';
import type { IPastedPage } from './pasted-page.interface.js';

/**
 * Longest wait for an answer, above the limit of the web itself: 4 minutes
 *
 * @type {number}
 */
const ANSWER_TIMEOUT_MS = 240_000;

/**
 * Code of a failure that came with none
 *
 * @type {string}
 */
const GENERAL_CODE = 'general';

/**
 * An address of the web UI — the build writes its origin into the manifest
 *
 * @param {string} path
 *
 * @returns {string}
 */
function webURL(path: string): string {
  return new URL(path, chrome.runtime.getManifest().homepage_url).href;
}

/**
 * The page of a vacancy in the web UI; the web adds the language to the address
 *
 * @param {number} vacancyId
 *
 * @returns {string}
 */
export function vacancyCardURL(vacancyId: number): string {
  return webURL(`/vacancies/${vacancyId}`);
}

/**
 * Send a copied page to the web UI and wait for its analysis
 *
 * @param {IPastedPage} page
 *
 * @throws {AnalysisError} `WEB_UNAVAILABLE`, `API_TIMEOUT` or the code the web answered
 *
 * @returns {Promise<IPastedVacancyAnswer>}
 */
export async function analysePage(page: IPastedPage): Promise<IPastedVacancyAnswer> {
  const body: IPastedVacancyRequest = { url: page.url, page_title: page.pageTitle, text: page.text };
  let response: Response;

  try {
    response = await fetch(webURL('/api/pasted-vacancies'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS)
    });
  } catch (error) {
    const isTimeout = error instanceof DOMException && error.name === 'TimeoutError';

    throw new AnalysisError(isTimeout ? 'API_TIMEOUT' : 'WEB_UNAVAILABLE', undefined, error);
  }

  const answer = (await response.json().catch(() => undefined)) as unknown;

  if (!response.ok || !answer) {
    const failure = answer as IPastedVacancyError | undefined;

    throw new AnalysisError(failure?.code ?? GENERAL_CODE, failure?.request_id);
  }

  return answer as IPastedVacancyAnswer;
}
