'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { ViewedKindEnum } from '@job-agent/shared';

import { APIClientError } from '@/server/a-p-i-client.error';
import { viewedAPI } from '@/server/api/viewed.a-p-i';

/**
 * A record as the browser sends it
 */
const recordSchema = z.object({ kind: z.enum(ViewedKindEnum), key: z.string().min(1) });

/**
 * Server Action of an opened record: the mark goes to the API, and the lists the browser keeps are read anew. A failure
 * only leaves the record unmarked
 *
 * @param {ViewedKindEnum} kind
 * @param {string} key
 *
 * @throws {Error} If something other than the API fails
 *
 * @returns {Promise<void>}
 */
export async function markViewedAction(kind: ViewedKindEnum, key: string): Promise<void> {
  const record = recordSchema.safeParse({ kind, key });

  if (!record.success) {
    return;
  }

  try {
    await viewedAPI.mark(record.data);
    revalidatePath('/[locale]', 'layout');
  } catch (error) {
    if (error instanceof APIClientError) {
      console.warn({ message: 'Record not marked as opened', code: error.code, kind: record.data.kind });

      return;
    }

    throw error;
  }
}
