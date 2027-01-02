import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';

import { getAdminEmails } from '../../auth/admin';
import { productIdentity, record, SUBMISSION_POLICY_VERSION } from '../submissionPolicy';
import { isNewUserSubmission, precheckMaterialsFromRow, snapshotHash } from '../submissionPrecheck';
import { effectivePrecheckState, PRECHECK_RULES_VERSION } from '../submissionPrecheckRules';

// A reviewer explicitly selects public guidance. Never accept free text or a raw report for display.
export type ReviewReturn = {
  toolId: string;
  ownerId: string;
  identity: string;
  snapshotHash: string;
  rulesVersion: string;
  checkedAt: string;
  expiresAt: string;
  reviewerId: string;
  reportSha256: string;
  confirmDisclosure: true;
  round: number;
  outcome: 'needs_changes' | 'passed';
  issues: { code: 'fact_scope' | 'media_rights'; locale: 'en' | 'cn' | 'tw' }[];
};

// The admin page previews the same eligibility gate that is rechecked under row lock.
export function reviewSnapshot(row: any, reviewerId: string) {
  const submission = record(row?.features?.submission),
    p = record(submission.precheck);
  if (
    !row ||
    !row.submitted_by ||
    row.submitted_by === reviewerId ||
    row.status !== 'draft' ||
    !isNewUserSubmission(row) ||
    row.features.publicationSource ||
    submission.commercial?.paymentConfirmed ||
    submission.commercial?.featuredPaymentConfirmed ||
    !['free', 'listing_once'].includes(submission.commercial?.plan) ||
    productIdentity(row.url) !== submission.originalIdentity ||
    snapshotHash(precheckMaterialsFromRow(row)) !== p.snapshotHash ||
    p.rulesVersion !== PRECHECK_RULES_VERSION ||
    !p.checkedAt ||
    p.checkedAt !== p.result?.checkedAt ||
    !(Date.parse(p.expiresAt) > Date.now()) ||
    ['archived', 'withdrawn'].includes(effectivePrecheckState(p)) ||
    p.state !== 'precheck_complete' ||
    p.result.state !== p.state ||
    p.result.snapshotHash !== p.snapshotHash ||
    p.result.rulesVersion !== p.rulesVersion ||
    p.result.issues?.length !== 0 ||
    p.result.holds?.length !== 1 ||
    p.result.holds[0].code !== 'independent_qa_pending'
  )
    return null;
  return {
    toolId: row.id as string,
    ownerId: row.submitted_by as string,
    identity: submission.originalIdentity,
    snapshotHash: p.snapshotHash,
    rulesVersion: p.rulesVersion,
    checkedAt: p.checkedAt,
    expiresAt: p.expiresAt,
    round: (p.feedback?.round || 0) + 1,
  };
}

// Only the server-side operator can attach the original independent review to a controlled replay.
type Delivery = {
  expectedRowHash: string;
  qaActor: string;
  disclosureSha256: string;
  rollback: boolean;
};

export async function returnSubmissionReview(
  client: PoolClient,
  reviewer: { id: string; email?: string; email_confirmed_at?: string | null },
  input: ReviewReturn,
  delivery?: Delivery,
) {
  await client.query('BEGIN');
  try {
    if (
      !reviewer.email_confirmed_at ||
      !getAdminEmails().includes(reviewer.email?.toLowerCase() || '') ||
      !reviewer.id ||
      reviewer.id !== input.reviewerId ||
      reviewer.id === input.ownerId ||
      input.confirmDisclosure !== true ||
      typeof input.reportSha256 !== 'string' ||
      !/^[0-9a-f]{64}$/.test(input.reportSha256) ||
      !Number.isSafeInteger(input.round) ||
      input.round < 1 ||
      !['needs_changes', 'passed'].includes(input.outcome) ||
      !Array.isArray(input.issues) ||
      input.issues.length > 4 ||
      (input.outcome === 'passed') !== (input.issues.length === 0)
    )
      throw new Error('An authorized independent reviewer must confirm the public summary.');
    if (
      delivery &&
      (!/^collaboration-agent:\/[\w/-]+$/.test(delivery.qaActor) ||
        !/^[0-9a-f]{64}$/.test(delivery.disclosureSha256) ||
        !/^[0-9a-f]{64}$/.test(delivery.expectedRowHash) ||
        typeof delivery.rollback !== 'boolean')
    )
      throw new Error('Invalid review delivery evidence.');
    const issues = input.issues
      .map(({ code, locale }) => {
        if (
          !['fact_scope', 'media_rights'].includes(code) ||
          !['en', 'cn', 'tw'].includes(locale) ||
          (code === 'media_rights' && locale !== 'en')
        )
          throw new Error('Invalid feedback category.');
        return {
          code,
          locale,
          field: code === 'fact_scope' ? 'limitations' : 'rightsStatement',
          responsibility: 'submitter',
        };
      })
      .sort((a, b) => (a.code + a.locale).localeCompare(b.code + b.locale));
    if (new Set(issues.map((x) => x.code + x.locale)).size !== issues.length) throw new Error('Duplicate issue.');
    const {
      rows: [row],
    } = await client.query('SELECT * FROM tools WHERE id=$1 AND submitted_by=$2 FOR UPDATE', [
      input.toolId,
      input.ownerId,
    ]);
    const submission = record(row?.features?.submission),
      p = record(submission.precheck);
    if (
      !reviewSnapshot(row, reviewer.id) ||
      submission.originalIdentity !== input.identity ||
      p.snapshotHash !== input.snapshotHash ||
      p.rulesVersion !== input.rulesVersion ||
      p.checkedAt !== input.checkedAt ||
      p.expiresAt !== input.expiresAt
    )
      throw new Error('Current eligible draft and checked snapshot required.');
    const feedback = {
      round: input.round,
      outcome: input.outcome,
      issues,
      checkedAt: p.checkedAt,
      expiresAt: p.expiresAt,
      snapshotHash: p.snapshotHash,
      rulesVersion: p.rulesVersion,
    };
    const history = submission.reviewFeedbackHistory || [];
    const reviewerKey = createHash('sha256')
      .update('submission-review:' + reviewer.id)
      .digest('hex');
    const source = delivery
      ? {
          channel: 'authorized_review_delivery',
          qaActor: delivery.qaActor,
          disclosureSha256: delivery.disclosureSha256,
        }
      : undefined;
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify([
          row.id,
          row.submitted_by,
          input.identity,
          feedback,
          reviewerKey,
          input.reportSha256,
          ...(source ? [source] : []),
        ]),
      )
      .digest('hex');
    const previous = history.find(
      (x: any) =>
        x.round === input.round &&
        x.checkedAt === p.checkedAt &&
        x.snapshotHash === p.snapshotHash &&
        x.expiresAt === p.expiresAt &&
        x.rulesVersion === p.rulesVersion,
    );
    if (previous?.fingerprint === fingerprint) {
      await client.query(delivery?.rollback ? 'ROLLBACK' : 'COMMIT');
      return { applied: false, round: input.round };
    }
    if (delivery && createHash('sha256').update(JSON.stringify(row)).digest('hex') !== delivery.expectedRowHash)
      throw new Error('Reviewed draft has changed.');
    if (
      previous ||
      input.round !== (p.feedback?.round || 0) + 1 ||
      (history.at(-1)?.qaActor && history.at(-1).qaActor !== delivery?.qaActor) ||
      (history.length && history.at(-1).reviewerKey !== reviewerKey)
    )
      throw new Error('Review conflict. Use the original reviewer and next round.');
    const at = new Date().toISOString();
    p.feedback = { ...feedback, at };
    if (input.outcome === 'needs_changes' && p.intent?.active) p.intent.requiresReconfirmation = true;
    submission.reviewFeedbackHistory = [
      ...history,
      {
        ...p.feedback,
        toolId: row.id,
        identity: input.identity,
        policyVersion: SUBMISSION_POLICY_VERSION,
        reviewerKey,
        ...source,
        reportSha256: input.reportSha256,
        fingerprint,
      },
    ];
    p.events = [
      ...(p.events || []),
      {
        kind: 'review_returned',
        role: 'reviewer',
        trigger: 'reviewer',
        key: fingerprint,
        at,
        round: input.round,
        codes: issues.map((i) => i.code),
        outcome: input.outcome,
        snapshotHash: p.snapshotHash,
        checkedAt: p.checkedAt,
        policyVersion: SUBMISSION_POLICY_VERSION,
        rulesVersion: p.rulesVersion,
      },
    ].slice(-100);
    const updated = await client.query(
      "UPDATE tools SET features=$1,updated_at=NOW() WHERE id=$2 AND submitted_by=$3 AND status='draft'",
      [row.features, row.id, row.submitted_by],
    );
    if (updated.rowCount !== 1) throw new Error('Draft changed.');
    if (delivery?.rollback) {
      await client.query('ROLLBACK');
      return { applied: false, rolledBack: true, round: input.round };
    }
    await client.query('COMMIT');
    return { applied: true, round: input.round };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
