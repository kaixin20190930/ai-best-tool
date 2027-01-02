'use server';

import { revalidatePath } from 'next/cache';
import { getPool } from '@/db/neon/client';

import { requireAuth } from '@/lib/auth/middleware';
import {
  changeOwnedIntent,
  ownerPrecheck,
  PrecheckPolicyError,
  runOwnedPrecheck,
} from '@/lib/services/submissionPrecheck';
import { LISTING_INTENT_ENABLED, PRECHECK_ENABLED } from '@/lib/services/submissionPrecheckRules';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export async function precheckOwnSubmission(id: string, hash: string, requestId: string) {
  try {
    const user = await requireAuth();
    if (!PRECHECK_ENABLED || !user.email_confirmed_at || !uuid.test(id))
      throw new Error('Verified original-draft access is required.');
    const client = await getPool().connect();
    try {
      const precheck = await runOwnedPrecheck(client, user, id, hash, requestId);
      revalidatePath('/profile/submissions');
      return { success: true, precheck: ownerPrecheck(precheck) };
    } finally {
      client.release();
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Precheck unavailable; your draft is retained.',
      code: error instanceof PrecheckPolicyError ? error.code : undefined,
      nextAt: error instanceof PrecheckPolicyError ? error.nextAt : undefined,
    };
  }
}
export async function updateSubmissionInterest(id: string, hash: string, operation: 'confirm' | 'cancel' | 'withdraw') {
  try {
    const user = await requireAuth();
    if (
      !user.email_confirmed_at ||
      !uuid.test(id) ||
      !['confirm', 'cancel', 'withdraw'].includes(operation) ||
      (operation === 'confirm' && !LISTING_INTENT_ENABLED)
    )
      throw new Error('Verified original-draft access is required.');
    const client = await getPool().connect();
    try {
      const precheck = await changeOwnedIntent(client, user.id, id, hash, operation);
      revalidatePath('/profile/submissions');
      return { success: true, precheck: ownerPrecheck(precheck) };
    } finally {
      client.release();
    }
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Unable to update interest.' };
  }
}
