'use server';

import { revalidatePath } from 'next/cache';
import { getPool } from '@/db/neon/client';

import { requireAuth } from '@/lib/auth/middleware';
import { submissionMaterialGaps } from '@/lib/services/submissionMaterials';
import {
  entityIdentitySql,
  productIdentity,
  publicationSourceEligible,
  record,
  STANDARD_LISTING,
  SUBMISSION_POLICY_VERSION,
} from '@/lib/services/submissionPolicy';
import {
  accountLockSql,
  assertDraftCapacity,
  ENTITY_CLAIM_KEY,
  findEntityConflict,
  isNewUserSubmission,
  normalizePrecheckInput,
  ownerDraftRow,
  ownerPrecheck,
  precheckView,
  preparePrecheckSave,
} from '@/lib/services/submissionPrecheck';
import { effectivePrecheckState, type PrecheckMaterials } from '@/lib/services/submissionPrecheckRules';

export interface SubmitToolInput extends PrecheckMaterials {
  toolId?: string;
  flowAttempt?: string;
  loginAttempt?: string;
  requestReview?: boolean;
  submissionPlan?: 'free' | 'standard_paid';
  fastTrack?: boolean;
  featuredDays?: number;
}
export async function getOwnSubmissionDraft(toolId: string) {
  const user = await requireAuth();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(toolId)) return null;
  const result = await getPool().query(
    `SELECT id, title, url, category_id, content, detail, tags, pricing, image_url, thumbnail_url, status, features, submitted_by, created_at FROM tools WHERE id=$1 AND submitted_by=$2 AND status IN ('draft','pending','rejected')`,
    [toolId, user.id],
  );
  return ownerDraftRow(result.rows[0]) || null;
}
export async function submitTool(
  input: SubmitToolInput,
): Promise<{
  success: boolean;
  error?: string;
  toolId?: string;
  gaps?: string[];
  status?: string;
  restored?: boolean;
  precheck?: any;
}> {
  const client = await getPool().connect();
  try {
    const user = await requireAuth();
    if (!user.email_confirmed_at) return { success: false, error: 'Verify your email before saving your submission.' };
    const url = new URL(
      /^https?:\/\//i.test(input.url.trim()) ? input.url.trim() : `https://${input.url.trim()}`,
    ).toString();
    const identity = productIdentity(url);
    if (input.website.trim().length < 2) return { success: false, error: 'Enter a product name.' };
    const materials = { ...input, url };
    const gaps = submissionMaterialGaps(materials);
    if ((input.description && input.description.length > 2000) || (input.detail && input.detail.length > 20000))
      return { success: false, error: 'Summary or details exceed the allowed length.' };
    const extra = normalizePrecheckInput(input);
    await client.query('BEGIN');
    await client.query(accountLockSql, [`submission-account:${user.id}`]);
    // New drafts and original-record edits acquire the same entity lock before reading rows.
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`tool-submission:${identity}`]);
    let existing: Record<string, any> | undefined;
    if (input.toolId) {
      const result = await client.query('SELECT * FROM tools WHERE id=$1 AND submitted_by=$2 FOR UPDATE', [
        input.toolId,
        user.id,
      ]);
      existing = result.rows[0];
      if (!existing || !['draft', 'pending', 'rejected'].includes(existing.status))
        throw new Error('This draft is unavailable or cannot be edited.');
      if (productIdentity(existing.url) !== identity)
        throw new Error('Keep the original product website and path. A different product needs a separate draft.');
    } else {
      // Same short claim section as final redirect/alias discovery; no network while held.
      await client.query(accountLockSql, [ENTITY_CLAIM_KEY]);
      const match = await client.query(
        `SELECT id,submitted_by,status FROM tools WHERE ${entityIdentitySql('url')}=$1 LIMIT 1`,
        [identity],
      );
      if (match.rows.length)
        throw new Error(
          match.rows[0].submitted_by === user.id
            ? `Resume your existing submission from My submissions.`
            : 'This product already has a record. Use the existing listing or contact the owner to correct it.',
        );
    }
    if (!existing && (await findEntityConflict(client, undefined, [url])))
      throw new Error(
        'This product already has a record or editorial candidate. Claim/correct the existing product; private record details are not disclosed.',
      );
    if (input.categoryId) {
      const category = await client.query('SELECT id FROM categories WHERE id=$1', [input.categoryId]);
      if (!category.rows.length) throw new Error('Choose an existing category.');
    }
    const now = new Date().toISOString();
    const features: Record<string, any> = existing
      ? record(existing.features)
      : {
          submission: {
            source: 'user',
            policyVersion: SUBMISSION_POLICY_VERSION,
            originalIdentity: identity,
            submittedByEmail: user.email,
            createdAt: now,
            commercial: { ...STANDARD_LISTING, status: 'draft_only', paymentConfirmed: false },
          },
        };
    const submission = record(features.submission);
    features.submission = {
      ...submission,
      materials: { checkedAt: now, gaps, complete: gaps.length === 0, input: extra },
      lastOwnerEditAt: now,
    };
    // Legacy commitments retain their original provenance / plan / dates. Editing never purchases or confirms payment.
    const legacy = existing && publicationSourceEligible(existing);
    const status = legacy && input.requestReview && !gaps.length ? 'pending' : 'draft';
    const title = { ...record(existing?.title), en: input.website.trim() };
    const content: Record<string, string> = { ...record(existing?.content), en: (input.description || '').trim() };
    const detail: Record<string, string> = { ...record(existing?.detail), en: (input.detail || '').trim() };
    const canonicalMaterials = {
      website: input.website.trim(),
      url,
      description: (input.description || '').trim(),
      detail: (input.detail || '').trim(),
      categoryId: input.categoryId || '',
      tags: (input.tags || '')
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)
        .join(', '),
      pricing: ['free', 'freemium', 'paid'].includes(input.pricing || '') ? input.pricing : '',
      imageUrl: input.imageUrl?.trim() || '',
      thumbnailUrl: input.thumbnailUrl?.trim() || '',
      ...extra,
    };
    const nextPrecheck = preparePrecheckSave(existing, canonicalMaterials, now, {
      attempt: input.flowAttempt,
      login: input.loginAttempt,
    });
    const inactive = ['archived', 'withdrawn', 'rejected', 'duplicate'];
    const previousState = effectivePrecheckState(record(record(record(existing?.features).submission).precheck));
    if (
      !existing ||
      (isNewUserSubmission(existing) &&
        inactive.includes(previousState) &&
        !inactive.includes(effectivePrecheckState(nextPrecheck)))
    )
      await assertDraftCapacity(client, user.id, existing?.id);
    features.submission.precheck = { ...nextPrecheck, newUserPolicy: !existing || isNewUserSubmission(existing) };
    for (const locale of ['cn', 'tw'] as const) {
      if (extra.translations[locale]?.summary) content[locale] = extra.translations[locale].summary;
      if (extra.translations[locale]?.detail) detail[locale] = extra.translations[locale].detail;
    }
    const values = [
      title,
      content,
      detail,
      url,
      input.categoryId || null,
      (input.tags || '')
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      ['free', 'freemium', 'paid'].includes(input.pricing || '') ? input.pricing : null,
      input.imageUrl?.trim() || null,
      input.thumbnailUrl?.trim() || null,
      features,
      status,
    ];
    let id: string;
    if (existing) {
      await client.query(
        `UPDATE tools SET title=$1,content=$2,detail=$3,url=$4,category_id=$5,tags=$6,pricing=$7,image_url=$8,thumbnail_url=$9,features=$10,status=$11,updated_at=NOW() WHERE id=$12 AND submitted_by=$13`,
        [...values, existing.id, user.id],
      );
      id = existing.id;
    } else {
      const slug =
        input.website
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'submission';
      const result = await client.query(
        `INSERT INTO tools (title,content,detail,url,category_id,tags,pricing,image_url,thumbnail_url,features,status,name,submitted_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [...values, `${slug}-${crypto.randomUUID().slice(0, 8)}`, user.id],
      );
      id = result.rows[0].id;
    }
    await client.query('COMMIT');
    revalidatePath('/profile/submissions');
    return {
      success: true,
      toolId: id,
      restored: ['archived', 'withdrawn'].includes(previousState),
      gaps,
      status,
      precheck: ownerPrecheck(precheckView(features.submission.precheck)),
    };
  } catch (error) {
    await client.query('ROLLBACK');
    return { success: false, error: error instanceof Error ? error.message : 'Unable to save draft.' };
  } finally {
    client.release();
  }
}
