'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { SourceCandidateDecisionEnum } from '@job-agent/shared';

import { APIClientError } from '@/server/a-p-i-client.error';
import { sourcesAPI } from '@/server/api/sources.a-p-i';
import { SourceAddErrorEnum } from '@/sources/source-add-error.enum';
import type { ISourceAddState } from '@/sources/source-add-state.interface';
import { validateSourceForm } from '@/sources/source-form.validator';

/**
 * Codes the API refuses a link with, and what the form says
 *
 * @type {Readonly<Record<string, SourceAddErrorEnum>>}
 */
const ERRORS: Readonly<Record<string, SourceAddErrorEnum>> = {
  REQUEST_INVALID: SourceAddErrorEnum.URL_INVALID,
  SOURCE_URL_INVALID: SourceAddErrorEnum.URL_INVALID,
  SOURCE_BOARD_UNREADABLE: SourceAddErrorEnum.BOARD_UNREADABLE,
  SOURCE_PAGE_UNREADABLE: SourceAddErrorEnum.PAGE_UNREADABLE
};

/**
 * Server Action of the form *Add a source*: the link goes to the API, which adds it as `sources:add` does and queues
 * its first scan. The list of sources renders anew with it
 *
 * @param {ISourceAddState} _previous
 * @param {FormData} form
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<ISourceAddState>}
 */
export async function addSourceAction(_previous: ISourceAddState, form: FormData): Promise<ISourceAddState> {
  const fields = validateSourceForm(form.get('url'), form.get('name'));

  if (typeof fields === 'string') {
    return { answer: null, error: fields };
  }

  try {
    const answer = await sourcesAPI.add(fields.url, fields.name);

    revalidatePath('/[locale]/sources', 'page');

    return { answer, error: null };
  } catch (error) {
    if (error instanceof APIClientError) {
      console.warn({ message: 'Source not added', code: error.code, apiCode: error.apiCode });

      return { answer: null, error: (error.apiCode === undefined ? undefined : ERRORS[error.apiCode]) ?? SourceAddErrorEnum.FAILED };
    }

    throw error;
  }
}

/**
 * A decision as the table sends it
 */
const decisionSchema = z.object({
  sourceCandidateId: z.number().int().positive(),
  decision: z.enum(SourceCandidateDecisionEnum)
});

/**
 * Server Action of the buttons of a candidate: the decision goes to the API, which applies it as a button of the
 * Telegram card does. The section renders anew with the new status — and with the new source when it was added
 *
 * @param {number} sourceCandidateId
 * @param {SourceCandidateDecisionEnum} decision
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<boolean>} False when the decision was not applied
 */
export async function decideCandidateAction(sourceCandidateId: number, decision: SourceCandidateDecisionEnum): Promise<boolean> {
  const fields = decisionSchema.safeParse({ sourceCandidateId, decision });

  if (!fields.success) {
    return false;
  }

  try {
    await sourcesAPI.decideCandidate(fields.data.sourceCandidateId, fields.data.decision);
    revalidatePath('/[locale]/sources', 'page');

    return true;
  } catch (error) {
    if (error instanceof APIClientError) {
      console.warn({ message: 'Source candidate not decided', code: error.code, apiCode: error.apiCode, sourceCandidateId });

      return false;
    }

    throw error;
  }
}

/**
 * The switch of a source as the table sends it
 */
const switchSchema = z.object({ sourceId: z.number().int().positive(), isActive: z.boolean() });

/**
 * Server Action of the switch of a source. The section renders anew with the new state
 *
 * @param {number} sourceId
 * @param {boolean} isActive
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<boolean>} False when the source was not switched
 */
export async function setSourceActiveAction(sourceId: number, isActive: boolean): Promise<boolean> {
  const fields = switchSchema.safeParse({ sourceId, isActive });

  if (!fields.success) {
    return false;
  }

  try {
    await sourcesAPI.setActive(fields.data.sourceId, fields.data.isActive);
    revalidatePath('/[locale]/sources', 'page');

    return true;
  } catch (error) {
    if (error instanceof APIClientError) {
      console.warn({ message: 'Source not switched', code: error.code, apiCode: error.apiCode, sourceId });

      return false;
    }

    throw error;
  }
}
