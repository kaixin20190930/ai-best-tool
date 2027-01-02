'use server';

import { revalidatePath } from 'next/cache';
import { getPool } from '@/db/neon/client';

import { requireAdmin } from '@/lib/auth/middleware';
import { returnSubmissionReview, type ReviewReturn } from '@/lib/services/admin/submissionFeedback';

export async function confirmSubmissionFeedback(input: Omit<ReviewReturn, 'reviewerId'>) {
  const reviewer = await requireAdmin();
  const client = await getPool().connect();
  try {
    const result = await returnSubmissionReview(client, reviewer, { ...input, reviewerId: reviewer.id });
    if (result.applied) {
      revalidatePath('/[locale]/admin/tools/[id]/edit', 'page');
      revalidatePath('/[locale]/profile/submissions', 'page');
      revalidatePath('/[locale]/submit', 'page');
    }
    return result;
  } finally {
    client.release();
  }
}
